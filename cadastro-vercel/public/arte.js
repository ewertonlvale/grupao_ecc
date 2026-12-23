// Arte de aniversário do ECC.
// A página é aberta pelo botão "Gerar arte de aniversário" do Odoo, com ?t=TOKEN.
// Busca os aniversariantes e os modelos em /api/arte, as imagens em /api/arte_imagem,
// e monta a arte num <canvas>: fundo fixo do modelo + foto(s) do casal + nome.
//
// Cada modelo pode ter até 2 vagas de foto. Cada vaga tem um retângulo (para enquadrar
// a foto) e, opcionalmente, uma máscara PNG com o formato exato da área visível da
// moldura — assim a foto respeita molduras redondas e enfeites que passam por cima.

(() => {
  const $ = (id) => document.getElementById(id);
  const token = new URLSearchParams(location.search).get('t') || '';
  const tela = $('tela');
  const ctx = tela.getContext('2d');
  const rad = (g) => (g * Math.PI) / 180;
  const camada = document.createElement('canvas'); // para aplicar a máscara da foto
  const cctx = camada.getContext('2d');

  let dados = null;            // { aniversariantes, modelos }
  let modeloId = null;
  let marcados = [];           // ids dos aniversariantes que entram na arte, em ordem
  let nomesEditados = false;
  let vagaAtiva = 0;
  const fundos = {};           // modeloId -> Image
  const mascaras = {};         // modeloId -> [Image|null, Image|null]
  const fotosCadastro = {};    // encontristaId -> Image (foto do cadastro)
  const fotosEscolhidas = {};  // `${encontristaId}:${vaga}` -> Image (escolhida no aparelho)
  let ajustes = [];            // por vaga: { zoom, ox, oy }

  const modelo = () => dados.modelos.find((m) => m.id === modeloId) || dados.modelos[0];
  const ejc = () => dados?.movimento === 'ejc';
  const pessoa = (id) => dados.aniversariantes.find((a) => a.id === id);
  const pessoaDaFoto = () => marcados[0];
  // A foto escolhida para a vaga 1 vale também para as outras, até que cada uma seja trocada.
  const fotoDaVaga = (i) => fotosEscolhidas[`${pessoaDaFoto()}:${i}`] || fotosEscolhidas[`${pessoaDaFoto()}:0`] || fotosCadastro[pessoaDaFoto()] || null;
  const novoAjuste = () => ({ zoom: 1, ox: 0, oy: 0 });
  function zerarAjustes() { ajustes = modelo().fotos.map(novoAjuste); vagaAtiva = 0; }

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

  // ---------- quais modelos servem para quem está marcado ----------
  function serve(m, ids = marcados) {
    if (m.publico === 'todos') return true;
    return ids.every((id) => pessoa(id)?.tipo === m.publico);
  }
  const modelosVisiveis = () => dados.modelos.filter((m) => serve(m));

  // ---------- nomes ----------
  function nomeDe(a) {
    if (!a || !a.nome) return '';
    if (!a.conjuge) return a.nome;
    return a.nome + (a.tipo === 'esposa' ? ' do ' : ' da ') + a.conjuge;
  }
  const nomesAutomaticos = () => marcados.map((id) => nomeDe(pessoa(id))).filter(Boolean).join('\n');

  // ---------- desenho ----------
  function medidasFoto(img, f, aj) {
    const base = Math.max(f.w / img.naturalWidth, f.h / img.naturalHeight);
    const dw = img.naturalWidth * base * aj.zoom;
    const dh = img.naturalHeight * base * aj.zoom;
    return { dw, dh, mx: (dw - f.w) / 2, my: (dh - f.h) / 2 };
  }
  function limitar(i) {
    const img = fotoDaVaga(i), f = modelo().fotos[i], aj = ajustes[i];
    if (!img || !f || !aj) return;
    const m = medidasFoto(img, f, aj);
    aj.ox = Math.max(-m.mx, Math.min(m.mx, aj.ox));
    aj.oy = Math.max(-m.my, Math.min(m.my, aj.oy));
  }

  const fonte = (n, t) => `${n.italico ? 'italic ' : ''}${n.peso} ${t}px "${n.fonte}", sans-serif`;
  function usarFonte(n, t) {
    ctx.font = fonte(n, t);
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${(n.espacamento || 0) * t}px`;
  }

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
        usarFonte(n, t);
        const linhas = quebrar(entradas.join(' '), n.w, n.linhas);
        if (linhas && linhas.length * t * 1.12 <= Math.max(n.h, t * 1.12)) return linhas.map((texto) => ({ texto, tam: t, espaco: false }));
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
      usarFonte(n, t);
      const grupos = entradas.map((e) => (podeQuebrar ? partir(e) : cabe(e) ? [e] : null));
      if (grupos.some((g) => !g)) return null;
      const nl = grupos.reduce((s, g) => s + g.length, 0);
      return nl * t * 1.15 + (grupos.length - 1) * t * 0.3 <= Math.max(n.h, t * 1.15) ? { t, grupos } : null;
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
    let entradas = $('nomes').value.split('\n').map((s) => s.trim()).filter(Boolean);
    if (n.maiusculas) entradas = entradas.map((s) => s.toLocaleUpperCase('pt-BR'));
    if (!entradas.length) return;
    const itens = arrumarNomes(n, entradas);
    ctx.save();
    ctx.translate(n.cx, n.cy);
    ctx.rotate(rad(n.angulo));
    ctx.fillStyle = n.cor;
    const esquerda = n.alinhamento === 'left';
    ctx.textAlign = esquerda ? 'left' : 'center';
    ctx.textBaseline = 'middle';
    const x = esquerda ? -n.w / 2 : 0;
    const total = itens.reduce((s, it) => s + it.tam * 1.15 + (it.espaco ? it.tam * 0.3 : 0), 0);
    let y = -total / 2;
    for (const it of itens) {
      if (it.espaco) y += it.tam * 0.3;
      usarFonte(n, it.tam);
      ctx.fillText(it.texto, x, y + it.tam * 0.575, n.w);
      y += it.tam * 1.15;
    }
    ctx.restore();
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }

  // Desenha a foto de uma vaga no contexto c (rotacionada e enquadrada).
  function pintarFoto(c, f, img, aj) {
    const md = medidasFoto(img, f, aj);
    c.save();
    c.translate(f.cx, f.cy);
    c.rotate(rad(f.angulo));
    c.drawImage(img, -md.dw / 2 + aj.ox, -md.dh / 2 + aj.oy, md.dw, md.dh);
    c.restore();
  }

  function desenharFotos(m) {
    m.fotos.forEach((f, i) => {
      const img = fotoDaVaga(i), aj = ajustes[i];
      if (!img || !aj) return;
      const masc = mascaras[m.id] && mascaras[m.id][i];
      if (masc) {
        camada.width = m.largura;
        camada.height = m.altura;
        cctx.clearRect(0, 0, m.largura, m.altura);
        pintarFoto(cctx, f, img, aj);
        cctx.globalCompositeOperation = 'destination-in';
        cctx.drawImage(masc, 0, 0, m.largura, m.altura);
        cctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(camada, 0, 0);
      } else {
        ctx.save();
        ctx.translate(f.cx, f.cy);
        ctx.rotate(rad(f.angulo));
        ctx.beginPath();
        ctx.rect(-f.w / 2, -f.h / 2, f.w, f.h);
        ctx.clip();
        ctx.rotate(-rad(f.angulo));
        ctx.translate(-f.cx, -f.cy);
        pintarFoto(ctx, f, img, aj);
        ctx.restore();
      }
    });
  }

  function desenhar() {
    const m = modelo();
    if (tela.width !== m.largura || tela.height !== m.altura) { tela.width = m.largura; tela.height = m.altura; }
    ctx.clearRect(0, 0, tela.width, tela.height);
    ctx.drawImage(fundos[m.id], 0, 0, m.largura, m.altura);
    desenharFotos(m);
    desenharNomes(m);
  }

  // ---------- painel ----------
  function montarModelos() {
    const caixa = $('modelos');
    caixa.replaceChildren(...modelosVisiveis().map((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.id = m.id;
      b.setAttribute('aria-pressed', String(m.id === modeloId));
      const img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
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
      det.textContent = (a.tipo === 'jovem' ? 'Jovem' : a.tipo === 'esposa' ? 'Esposa' : 'Marido') + (a.conjuge ? ' · cônjuge: ' + a.conjuge : '') +
        (m.fotos.length ? (a.temFoto ? ' · com foto' : ' · sem foto no cadastro') : '');
      txt.append(forte, det);
      rotulo.append(inp, txt);
      return rotulo;
    }));
    $('notaMax').textContent = dados.aniversariantes.length < 2 ? '' :
      unico ? 'Este modelo leva 1 aniversariante. Para os outros, gere uma arte para cada um.' :
      `Este modelo aceita até ${m.max_pessoas} aniversariantes na mesma arte.`;
  }

  function montarVagas() {
    const m = modelo();
    const caixa = $('vagas');
    caixa.hidden = m.fotos.length < 2;
    caixa.replaceChildren(...m.fotos.map((_, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'botao-sec';
      b.dataset.vaga = i;
      b.setAttribute('aria-pressed', String(i === vagaAtiva));
      b.textContent = `Foto ${i + 1}`;
      return b;
    }));
  }

  function atualizarFoto() {
    const m = modelo();
    $('blocoFoto').hidden = !m.fotos.length;
    montarVagas();
    const pede = m.fotos.length && pessoa(pessoaDaFoto())?.pedeAutorizacao;
    $('avisoFoto').hidden = !pede;
    if (pede) $('avisoFoto').textContent = `${pessoa(pessoaDaFoto()).nome} é menor de 18 anos. Antes de publicar a arte com foto, é necessária a autorização do pai, da mãe ou do responsável.`;
    const img = m.fotos.length ? fotoDaVaga(vagaAtiva) : null;
    tela.classList.toggle('com-foto', Boolean(img));
    $('zoom').disabled = !img;
    $('centralizar').disabled = !img;
    $('zoom').value = ajustes[vagaAtiva]?.zoom || 1;
    if (!m.fotos.length) {
      $('dica').textContent = 'Modelo sem foto: só os nomes mudam.';
      return;
    }
    const a = pessoa(pessoaDaFoto());
    const qual = m.fotos.length > 1 ? `Foto ${vagaAtiva + 1}: ` : '';
    if (fotosEscolhidas[`${a?.id}:${vagaAtiva}`] || fotosEscolhidas[`${a?.id}:0`]) $('notaFoto').textContent = qual + 'usando a foto escolhida no aparelho (ela não é salva no cadastro).';
    else if (fotosCadastro[a?.id]) $('notaFoto').textContent = qual + (ejc() ? 'foto do cadastro do jovem.' : 'foto do cadastro do casal.');
    else if (a?.temFoto) $('notaFoto').textContent = 'A foto do cadastro não pôde ser carregada. Escolha uma do aparelho.';
    else $('notaFoto').textContent = ejc() ? 'Este jovem ainda não tem foto no cadastro. Escolha uma do aparelho.' : 'Este casal ainda não tem foto no cadastro. Escolha uma do aparelho.';
    $('dica').textContent = img
      ? (m.fotos.length > 1
        ? 'Toque numa das fotos da prévia para escolher qual ajustar. Arraste para enquadrar e use o zoom.'
        : 'Arraste a foto na prévia para enquadrar. Use o zoom (ou dois dedos) para aproximar.')
      : (ejc() ? 'Escolha uma foto do jovem para aparecer na moldura.' : 'Escolha uma foto do casal para aparecer na moldura.');
  }

  function atualizarNomes() {
    if (!nomesEditados) $('nomes').value = nomesAutomaticos();
    desenhar();
  }

  function aplicarModelo() {
    const visiveis = modelosVisiveis();
    if (!visiveis.some((m) => m.id === modeloId)) modeloId = (visiveis[0] || dados.modelos[0]).id;
    const m = modelo();
    if (marcados.length > m.max_pessoas) marcados = marcados.slice(0, m.max_pessoas);
    if (!marcados.length && dados.aniversariantes.length) marcados = [dados.aniversariantes[0].id];
    zerarAjustes();
    montarModelos();
    montarPessoas();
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
    aplicarModelo();
  });

  $('vagas').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-vaga]');
    if (!b) return;
    vagaAtiva = Number(b.dataset.vaga);
    atualizarFoto();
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
    fotosEscolhidas[`${pessoaDaFoto()}:${vagaAtiva}`] = img;
    if (vagaAtiva === 0) ajustes = ajustes.map((aj, i) => (i === 0 || !fotosEscolhidas[`${pessoaDaFoto()}:${i}`] ? novoAjuste() : aj));
    else ajustes[vagaAtiva] = novoAjuste();
    $('status').textContent = '';
    atualizarFoto();
    desenhar();
  });
  $('zoom').addEventListener('input', () => {
    const aj = ajustes[vagaAtiva]; if (!aj) return;
    aj.zoom = Number($('zoom').value); limitar(vagaAtiva); desenhar();
  });
  $('centralizar').addEventListener('click', () => {
    ajustes[vagaAtiva] = novoAjuste(); $('zoom').value = 1; desenhar();
  });

  // ---------- arrastar e pinça ----------
  const toques = new Map();
  let pinca = null;
  const ativo = () => Boolean(modelo().fotos.length && fotoDaVaga(vagaAtiva));
  const escala = () => tela.width / tela.getBoundingClientRect().width;
  function pontoNaTela(e) {
    const r = tela.getBoundingClientRect(), k = escala();
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k };
  }
  function vagaNoPonto(p) {
    return modelo().fotos.findIndex((f) => {
      const a = rad(-f.angulo), dx = p.x - f.cx, dy = p.y - f.cy;
      const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
      return Math.abs(lx) <= f.w / 2 && Math.abs(ly) <= f.h / 2;
    });
  }
  function mover(dx, dy) {
    const f = modelo().fotos[vagaAtiva], aj = ajustes[vagaAtiva];
    const a = rad(-f.angulo), c = Math.cos(a), s = Math.sin(a), k = escala();
    aj.ox += (dx * c - dy * s) * k;
    aj.oy += (dx * s + dy * c) * k;
    limitar(vagaAtiva);
    desenhar();
  }
  function mudarZoom(z) {
    const aj = ajustes[vagaAtiva]; if (!aj) return;
    aj.zoom = Math.max(1, Math.min(4, z)); $('zoom').value = aj.zoom; limitar(vagaAtiva); desenhar();
  }
  tela.addEventListener('pointerdown', (e) => {
    if (!modelo().fotos.length) return;
    if (!toques.size && modelo().fotos.length > 1) {
      const v = vagaNoPonto(pontoNaTela(e));
      if (v >= 0 && v !== vagaAtiva) { vagaAtiva = v; atualizarFoto(); }
    }
    if (!ativo()) return;
    tela.setPointerCapture(e.pointerId);
    toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
    tela.classList.add('arrastando');
    if (toques.size === 2) {
      const [a, b] = [...toques.values()];
      pinca = { d: Math.hypot(a.x - b.x, a.y - b.y), z: ajustes[vagaAtiva].zoom };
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
    mudarZoom(ajustes[vagaAtiva].zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06));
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
    if (ejc()) {
      document.title = 'Arte de aniversário · EJC';
      $('subtitulo').textContent = 'EJC da Paróquia N. Sra. da Conceição Aparecida';
      $('tituloFoto').textContent = 'Foto do jovem';
    }

    const t = encodeURIComponent(token);
    const fontesUsadas = [...new Set(dados.modelos.map((m) => fonte(m.nome_area, 40)))];
    await Promise.all([
      ...dados.modelos.map(async (m) => {
        const base = `/api/arte_imagem?t=${t}&modelo=${m.id}`;
        const [fundo, ...masc] = await Promise.all([
          carregarImagem(base),
          ...m.fotos.map((f, i) => (f.mascara ? carregarImagem(`${base}&mascara=${i + 1}`) : null))
        ]);
        fundos[m.id] = fundo;
        mascaras[m.id] = masc;
      }),
      ...dados.aniversariantes.filter((a) => a.temFoto).map(async (a) => {
        const img = await carregarImagem(`/api/arte_imagem?t=${t}&foto=${a.id}`);
        if (img) fotosCadastro[a.id] = img;
      }),
      ...fontesUsadas.map((f) => document.fonts.load(f).catch(() => null))
    ]);
    dados.modelos = dados.modelos.filter((m) => fundos[m.id]);
    if (!dados.modelos.length) return erro('Não consegui carregar as imagens dos modelos. Recarregue a página.');

    // Começa com todos os aniversariantes; se forem vários, num modelo que aceite todos.
    marcados = dados.aniversariantes.map((a) => a.id);
    const n = marcados.length;
    const cabeTodos = dados.modelos.find((m) => m.max_pessoas >= n && serve(m));
    const primeiro = dados.modelos.find((m) => serve(m, [marcados[0]]));
    if (n > 1 && cabeTodos) modeloId = cabeTodos.id;
    else { marcados = [marcados[0]]; modeloId = (primeiro || dados.modelos[0]).id; marcados = dados.aniversariantes.map((a) => a.id); }

    $('carregando').hidden = true;
    $('arte').hidden = false;
    aplicarModelo();
  }

  iniciar();
})();
