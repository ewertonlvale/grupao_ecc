// Arte de aniversário do ECC.
// A página é aberta pelo botão "Gerar arte de aniversário" do Odoo, com ?t=TOKEN.
// Busca os aniversariantes e os modelos em /api/arte, as imagens em /api/arte_imagem,
// e monta a arte num <canvas>: fundo fixo do modelo + foto do casal + nome.

(() => {
  const $ = (id) => document.getElementById(id);
  const token = new URLSearchParams(location.search).get('t') || '';
  const tela = $('tela');
  const ctx = tela.getContext('2d');
  const rad = (g) => (g * Math.PI) / 180;

  let dados = null;            // { aniversariantes, modelos }
  let modeloId = null;
  let marcados = [];           // ids dos aniversariantes que entram na arte, em ordem
  let nomesEditados = false;
  const fundos = {};           // modeloId -> Image
  const fotosCadastro = {};    // encontristaId -> Image (foto do Drive)
  const fotosEscolhidas = {};  // encontristaId -> Image (escolhida no aparelho)
  let zoom = 1, ox = 0, oy = 0;

  const modelo = () => dados.modelos.find((m) => m.id === modeloId) || dados.modelos[0];
  const pessoa = (id) => dados.aniversariantes.find((a) => a.id === id);
  const pessoaDaFoto = () => marcados[0];
  const fotoAtual = () => fotosEscolhidas[pessoaDaFoto()] || fotosCadastro[pessoaDaFoto()] || null;

  function erro(msg) {
    $('carregando').hidden = true;
    $('arte').hidden = true;
    $('erro').textContent = msg;
    $('erro').hidden = false;
  }

  function carregarImagem(src) {
    return new Promise((ok) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => ok(null);
      img.src = src;
    });
  }

  // ---------- nomes ----------
  function nomeDe(a) {
    if (!a || !a.nome) return '';
    if (!a.conjuge) return a.nome;
    return a.nome + (a.tipo === 'esposa' ? ' do ' : ' da ') + a.conjuge;
  }
  const nomesAutomaticos = () => marcados.map((id) => nomeDe(pessoa(id))).filter(Boolean).join('\n');

  // ---------- desenho ----------
  function medidasFoto(img, f) {
    const base = Math.max(f.w / img.naturalWidth, f.h / img.naturalHeight);
    const dw = img.naturalWidth * base * zoom;
    const dh = img.naturalHeight * base * zoom;
    return { dw, dh, mx: (dw - f.w) / 2, my: (dh - f.h) / 2 };
  }
  function limitar() {
    const img = fotoAtual(), f = modelo().foto;
    if (!img || !f) return;
    const m = medidasFoto(img, f);
    ox = Math.max(-m.mx, Math.min(m.mx, ox));
    oy = Math.max(-m.my, Math.min(m.my, oy));
  }
  const fonte = (n, t) => `${n.peso} ${t}px "${n.fonte}", sans-serif`;

  function quebrar(texto, largura, maxLinhas) {
    const linhas = [];
    let atual = '';
    for (const p of texto.split(/\s+/).filter(Boolean)) {
      const teste = atual ? atual + ' ' + p : p;
      if (!atual || ctx.measureText(teste).width <= largura) atual = teste;
      else { linhas.push(atual); atual = p; }
    }
    if (atual) linhas.push(atual);
    return linhas.length <= maxLinhas && linhas.every((l) => ctx.measureText(l).width <= largura) ? linhas : null;
  }

  // Devolve [{texto, tam, espaco}] já com os tamanhos de fonte decididos.
  function arrumarNomes(n, entradas) {
    if (n.modo === 'quebra') {
      // Um nome só, que pode quebrar em até n.linhas linhas, todas do mesmo tamanho.
      for (let t = n.max; t >= n.min; t--) {
        ctx.font = fonte(n, t);
        const linhas = quebrar(entradas.join(' '), n.w, n.linhas);
        if (linhas && linhas.length * t * 1.12 <= n.h) return linhas.map((texto) => ({ texto, tam: t, espaco: false }));
      }
      return [{ texto: entradas.join(' '), tam: n.min, espaco: false }];
    }
    // Vários nomes, todos do mesmo tamanho; um nome comprido quebra antes do "da/do".
    const cabe = (s) => ctx.measureText(s).width <= n.w;
    const partir = (nome) => {
      if (cabe(nome)) return [nome];
      const m = nome.match(/^(.*\S)\s+((?:da|do)\s+.*)$/i);
      if (m && cabe(m[1]) && cabe(m[2])) return [m[1], m[2]];
      return quebrar(nome, n.w, 2);
    };
    const montar = (t, podeQuebrar) => {
      ctx.font = fonte(n, t);
      const grupos = entradas.map((e) => (podeQuebrar ? partir(e) : cabe(e) ? [e] : null));
      if (grupos.some((g) => !g)) return null;
      const nl = grupos.reduce((s, g) => s + g.length, 0);
      return nl * t * 1.15 + (grupos.length - 1) * t * 0.3 <= n.h ? { t, grupos } : null;
    };
    const melhor = (podeQuebrar) => {
      for (let t = n.max; t >= n.min; t--) { const r = montar(t, podeQuebrar); if (r) return r; }
      return null;
    };
    const umaLinha = melhor(false), quebrado = melhor(true);
    const esc = (umaLinha && (!quebrado || umaLinha.t >= quebrado.t * 0.85) ? umaLinha : quebrado)
      || { t: n.min, grupos: entradas.map((e) => [e]) };
    const itens = [];
    esc.grupos.forEach((g, gi) => g.forEach((texto, li) => itens.push({ texto, tam: esc.t, espaco: gi > 0 && li === 0 })));
    return itens;
  }

  function desenharNomes(m) {
    const n = m.nome_area;
    const entradas = $('nomes').value.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!entradas.length) return;
    const itens = arrumarNomes(n, entradas);
    ctx.save();
    ctx.translate(n.cx, n.cy);
    ctx.rotate(rad(n.angulo));
    ctx.fillStyle = n.cor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const total = itens.reduce((s, x) => s + x.tam * 1.15 + (x.espaco ? x.tam * 0.3 : 0), 0);
    let y = -total / 2;
    for (const x of itens) {
      if (x.espaco) y += x.tam * 0.3;
      ctx.font = fonte(n, x.tam);
      ctx.fillText(x.texto, 0, y + x.tam * 0.575, n.w);
      y += x.tam * 1.15;
    }
    ctx.restore();
  }

  function desenhar() {
    const m = modelo();
    if (tela.width !== m.largura || tela.height !== m.altura) { tela.width = m.largura; tela.height = m.altura; }
    ctx.clearRect(0, 0, tela.width, tela.height);
    ctx.drawImage(fundos[m.id], 0, 0, m.largura, m.altura);
    const img = fotoAtual();
    if (m.foto && img) {
      const f = m.foto, md = medidasFoto(img, f);
      ctx.save();
      ctx.translate(f.cx, f.cy);
      ctx.rotate(rad(f.angulo));
      ctx.beginPath();
      ctx.rect(-f.w / 2, -f.h / 2, f.w, f.h);
      ctx.clip();
      ctx.drawImage(img, -md.dw / 2 + ox, -md.dh / 2 + oy, md.dw, md.dh);
      ctx.restore();
    }
    desenharNomes(m);
  }

  // ---------- painel ----------
  function montarModelos() {
    const caixa = $('modelos');
    caixa.replaceChildren(...dados.modelos.map((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.id = m.id;
      b.setAttribute('aria-pressed', String(m.id === modeloId));
      const img = document.createElement('img');
      img.alt = '';
      img.src = fundos[m.id].src;
      const nome = document.createElement('span');
      nome.textContent = m.nome;
      b.append(img, nome);
      if (m.detalhe) { const s = document.createElement('small'); s.textContent = m.detalhe; b.append(s); }
      return b;
    }));
  }

  function montarPessoas() {
    const m = modelo();
    const unico = m.max_pessoas === 1;
    $('pessoas').replaceChildren(...dados.aniversariantes.map((a) => {
      const rotulo = document.createElement('label');
      rotulo.className = 'pessoa';
      const inp = document.createElement('input');
      inp.type = unico ? 'radio' : 'checkbox';
      inp.name = 'quem';
      inp.value = a.id;
      inp.checked = marcados.includes(a.id);
      inp.disabled = !unico && !inp.checked && marcados.length >= m.max_pessoas;
      const txt = document.createElement('span');
      const forte = document.createElement('strong');
      forte.textContent = a.nome;
      const det = document.createElement('small');
      det.textContent = (a.tipo === 'esposa' ? 'Esposa' : 'Marido') + (a.conjuge ? ' · cônjuge: ' + a.conjuge : '') +
        (m.foto ? (a.temFoto || fotosEscolhidas[a.id] ? ' · com foto' : ' · sem foto no cadastro') : '');
      txt.append(forte, det);
      rotulo.append(inp, txt);
      return rotulo;
    }));
    $('notaMax').textContent = dados.aniversariantes.length < 2 ? '' :
      unico ? 'Este modelo leva 1 aniversariante. Para os outros, gere uma arte para cada um.' :
      `Este modelo aceita até ${m.max_pessoas} aniversariantes na mesma arte.`;
  }

  function atualizarFoto() {
    const m = modelo();
    $('blocoFoto').hidden = !m.foto;
    const img = fotoAtual();
    tela.classList.toggle('com-foto', Boolean(m.foto && img));
    $('zoom').disabled = !img;
    $('centralizar').disabled = !img;
    $('zoom').value = zoom;
    if (!m.foto) {
      $('dica').textContent = 'Modelo sem foto: só os nomes mudam.';
      return;
    }
    const a = pessoa(pessoaDaFoto());
    if (fotosEscolhidas[a?.id]) $('notaFoto').textContent = 'Usando a foto escolhida no aparelho (ela não é salva no cadastro).';
    else if (fotosCadastro[a?.id]) $('notaFoto').textContent = 'Foto do cadastro do casal.';
    else if (a?.temFoto) $('notaFoto').textContent = 'A foto do cadastro não pôde ser carregada. Escolha uma do aparelho.';
    else $('notaFoto').textContent = 'Este casal ainda não tem foto no cadastro. Escolha uma do aparelho.';
    $('dica').textContent = img
      ? 'Arraste a foto na prévia para enquadrar. Use o zoom (ou dois dedos) para aproximar.'
      : 'Escolha uma foto do casal para aparecer na moldura.';
  }

  function atualizarNomes() {
    if (!nomesEditados) $('nomes').value = nomesAutomaticos();
    desenhar();
  }

  function aplicarModelo() {
    const m = modelo();
    if (marcados.length > m.max_pessoas) marcados = marcados.slice(0, m.max_pessoas);
    if (!marcados.length && dados.aniversariantes.length) marcados = [dados.aniversariantes[0].id];
    montarModelos();
    montarPessoas();
    zoom = 1; ox = 0; oy = 0;
    atualizarFoto();
    atualizarNomes();
  }

  $('modelos').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-id]');
    if (!b) return;
    modeloId = Number(b.dataset.id);
    aplicarModelo();
  });

  $('pessoas').addEventListener('change', (e) => {
    const id = Number(e.target.value);
    if (e.target.type === 'radio') marcados = [id];
    else if (e.target.checked) marcados = [...marcados, id];
    else marcados = marcados.filter((x) => x !== id);
    if (!marcados.length) marcados = [id]; // sempre pelo menos um
    nomesEditados = false;
    zoom = 1; ox = 0; oy = 0;
    montarPessoas();
    atualizarFoto();
    atualizarNomes();
  });

  $('nomes').addEventListener('input', () => {
    const v = $('nomes').value;
    nomesEditados = v.trim() !== '' && v !== nomesAutomaticos();
    desenhar();
  });

  // ---------- foto escolhida no aparelho ----------
  $('foto').addEventListener('change', async (e) => {
    const arq = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!arq) return;
    const img = await carregarImagem(URL.createObjectURL(arq));
    if (!img) { $('status').textContent = 'Não consegui abrir essa imagem. Tente outra foto (JPG ou PNG).'; return; }
    fotosEscolhidas[pessoaDaFoto()] = img;
    zoom = 1; ox = 0; oy = 0;
    $('status').textContent = '';
    montarPessoas();
    atualizarFoto();
    desenhar();
  });
  $('zoom').addEventListener('input', () => { zoom = Number($('zoom').value); limitar(); desenhar(); });
  $('centralizar').addEventListener('click', () => { zoom = 1; ox = 0; oy = 0; $('zoom').value = 1; desenhar(); });

  // ---------- arrastar e pinça ----------
  const toques = new Map();
  let pinca = null;
  const ativo = () => Boolean(modelo().foto && fotoAtual());
  const escala = () => tela.width / tela.getBoundingClientRect().width;
  function mover(dx, dy) {
    const a = rad(-modelo().foto.angulo), c = Math.cos(a), s = Math.sin(a), k = escala();
    ox += (dx * c - dy * s) * k;
    oy += (dx * s + dy * c) * k;
    limitar();
    desenhar();
  }
  function mudarZoom(z) { zoom = Math.max(1, Math.min(4, z)); $('zoom').value = zoom; limitar(); desenhar(); }
  tela.addEventListener('pointerdown', (e) => {
    if (!ativo()) return;
    tela.setPointerCapture(e.pointerId);
    toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
    tela.classList.add('arrastando');
    if (toques.size === 2) {
      const [a, b] = [...toques.values()];
      pinca = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom };
    }
  });
  tela.addEventListener('pointermove', (e) => {
    if (!toques.has(e.pointerId)) return;
    const ant = toques.get(e.pointerId);
    toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (toques.size === 1) mover(e.clientX - ant.x, e.clientY - ant.y);
    else if (pinca) {
      const [a, b] = [...toques.values()];
      mudarZoom((pinca.z * Math.hypot(a.x - b.x, a.y - b.y)) / pinca.d);
    }
  });
  function soltar(e) {
    toques.delete(e.pointerId);
    if (toques.size < 2) pinca = null;
    if (!toques.size) tela.classList.remove('arrastando');
  }
  tela.addEventListener('pointerup', soltar);
  tela.addEventListener('pointercancel', soltar);
  tela.addEventListener('wheel', (e) => {
    if (!ativo()) return;
    e.preventDefault();
    mudarZoom(zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06));
  }, { passive: false });

  // ---------- baixar e compartilhar ----------
  function nomeArquivo() {
    const base = ($('nomes').value.split('\n')[0].trim() || 'aniversario')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60);
    return `arte-aniversario-${base}.png`;
  }
  const gerarPng = () => { desenhar(); return new Promise((ok) => tela.toBlob(ok, 'image/png')); };

  $('baixar').addEventListener('click', async () => {
    const blob = await gerarPng();
    if (!blob) { $('status').textContent = 'Não consegui gerar a imagem.'; return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nomeArquivo();
    document.body.append(a);
    a.click();
    a.remove();
    // Em alguns celulares o download direto não abre nada: mostra a imagem para salvar.
    if (/iPhone|iPad|iPod/.test(navigator.userAgent)) { $('imgPronta').src = url; $('modal').hidden = false; }
    $('status').textContent = 'Arte gerada.';
  });

  if (navigator.canShare && navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] })) {
    $('compartilhar').hidden = false;
    $('compartilhar').addEventListener('click', async () => {
      const blob = await gerarPng();
      if (!blob) return;
      try {
        await navigator.share({ files: [new File([blob], nomeArquivo(), { type: 'image/png' })] });
      } catch (e) {
        if (e.name !== 'AbortError') $('status').textContent = 'Não foi possível compartilhar. Use "Baixar arte".';
      }
    });
  }
  $('fechar').addEventListener('click', () => { $('modal').hidden = true; });

  // ---------- início ----------
  async function iniciar() {
    if (!token) return erro('Abra esta página pelo botão "Gerar arte de aniversário" no Odoo (Aniversários → Ações).');
    let r, j;
    try {
      r = await fetch('/api/arte?t=' + encodeURIComponent(token), { cache: 'no-store' });
      j = await r.json();
    } catch {
      return erro('Sem conexão com o servidor. Confira a internet e recarregue a página.');
    }
    if (!r.ok) return erro(j.erro || 'Não foi possível abrir a arte.');
    dados = j;

    const t = encodeURIComponent(token);
    await Promise.all([
      ...dados.modelos.map(async (m) => { fundos[m.id] = await carregarImagem(`/api/arte_imagem?t=${t}&modelo=${m.id}`); }),
      ...dados.aniversariantes.filter((a) => a.temFoto).map(async (a) => {
        const img = await carregarImagem(`/api/arte_imagem?t=${t}&foto=${a.id}`);
        if (img) fotosCadastro[a.id] = img;
      }),
      document.fonts.load('600 40px "Fredoka"'),
      document.fonts.load('600 40px "Poppins"')
    ]);
    dados.modelos = dados.modelos.filter((m) => fundos[m.id]);
    if (!dados.modelos.length) return erro('Não consegui carregar as imagens dos modelos. Recarregue a página.');

    // Começa com todos os aniversariantes; se forem vários, num modelo que aceite todos.
    const n = dados.aniversariantes.length;
    const cabeTodos = dados.modelos.find((m) => m.max_pessoas >= n);
    modeloId = (n > 1 && cabeTodos ? cabeTodos : dados.modelos[0]).id;
    marcados = dados.aniversariantes.map((a) => a.id);

    $('carregando').hidden = true;
    $('arte').hidden = false;
    aplicarModelo();
  }

  iniciar();
})();
