/* Ficha cadastral do ECC: formulário em etapas.
   Sem dependências; heic2any só é carregado se a foto vier em HEIC. */
(function () {
  'use strict';

  // O formulário do EJC usa este mesmo arquivo e troca só o que muda (ver ejc/ejc.js).
  var CFG = window.FICHA_CONFIG || {};
  var DEMO = window.ECC_DEMO === true || new URLSearchParams(location.search).has('demo');
  var CHAVE_RASCUNHO = CFG.rascunho || 'ecc_ficha_rascunho_v1';
  var FOTO_LARGURA = 1000;
  var FOTO_QUALIDADE = 0.78;

  var form = document.getElementById('ficha');
  var etapas = Array.prototype.slice.call(form.querySelectorAll('.etapa'));
  var btnVoltar = document.getElementById('voltar');
  var btnAvancar = document.getElementById('avancar');
  var nav = document.getElementById('nav');
  var barra = document.getElementById('barra');
  var contador = document.getElementById('contador');
  var erroGeral = document.getElementById('erroGeral');

  var atual = 0;
  var fotoDataUrl = null;      // JPEG já comprimido (data:image/jpeg;base64,...)
  var fotoProcessando = false;
  var rascunhoPronto = false;   // só grava depois que as listas do Odoo chegaram
  var rascunhoInicial = null;
  var enviando = false;

  var $ = function (sel, raiz) { return (raiz || document).querySelector(sel); };
  var $$ = function (sel, raiz) { return Array.prototype.slice.call((raiz || document).querySelectorAll(sel)); };

  // ================= Navegação =================

  function mostrarEtapa(i, focar) {
    atual = Math.max(0, Math.min(i, etapas.length - 1));
    etapas.forEach(function (sec, n) { sec.hidden = n !== atual; });

    var sec = etapas[atual];
    contador.textContent = 'Etapa ' + (atual + 1) + ' de ' + etapas.length + ': ' + sec.dataset.titulo;
    barra.style.width = ((atual + 1) / etapas.length * 100) + '%';

    btnVoltar.hidden = atual === 0;
    nav.classList.toggle('so-avancar', atual === 0);
    var ultima = atual === etapas.length - 1;
    btnAvancar.textContent = ultima ? 'Enviar ficha' : 'Continuar';

    if (CFG.aoMostrar) CFG.aoMostrar(sec, AJUDA);
    if (sec.dataset.etapa === 'revisao') montarResumo();
    esconderErroGeral();
    salvarRascunho();
    window.scrollTo(0, 0);
    if (focar) {
      var h = $('h1', sec);
      h.setAttribute('tabindex', '-1');
      h.focus({ preventScroll: true });
    }
  }

  btnAvancar.addEventListener('click', function () {
    if (atual === etapas.length - 1) return enviar();
    if (!validarEtapa(etapas[atual])) return;
    mostrarEtapa(atual + 1, true);
  });

  btnVoltar.addEventListener('click', function () { mostrarEtapa(atual - 1, true); });

  // Enter num campo avança em vez de enviar o formulário inteiro
  form.addEventListener('submit', function (e) { e.preventDefault(); btnAvancar.click(); });

  // ================= Máscaras =================

  function mascaraData(v) {
    v = v.replace(/\D/g, '').slice(0, 8);
    if (v.length > 4) return v.slice(0, 2) + '/' + v.slice(2, 4) + '/' + v.slice(4);
    if (v.length > 2) return v.slice(0, 2) + '/' + v.slice(2);
    return v;
  }

  function mascaraTelefone(v) {
    v = v.replace(/\D/g, '').slice(0, 11);
    if (v.length === 0) return '';
    if (v.length <= 2) return '(' + v;
    if (v.length <= 6) return '(' + v.slice(0, 2) + ') ' + v.slice(2);
    if (v.length <= 10) return '(' + v.slice(0, 2) + ') ' + v.slice(2, 6) + '-' + v.slice(6);
    return '(' + v.slice(0, 2) + ') ' + v.slice(2, 7) + '-' + v.slice(7);
  }

  $$('.js-data').forEach(function (el) {
    el.addEventListener('input', function () { el.value = mascaraData(el.value); limparErro(el); });
  });
  $$('.js-telefone').forEach(function (el) {
    el.addEventListener('input', function () { el.value = mascaraTelefone(el.value); limparErro(el); });
  });
  form.addEventListener('input', function (e) {
    if (e.target.matches('input[type="text"], select')) limparErro(e.target);
  });

  // ================= Validação =================

  /** "31/12/1980" → "1980-12-31", ou null se não for data real no passado */
  function dataParaIso(v) {
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v || '');
    if (!m) return null;
    var d = +m[1], mes = +m[2], a = +m[3];
    var dt = new Date(a, mes - 1, d);
    if (dt.getFullYear() !== a || dt.getMonth() !== mes - 1 || dt.getDate() !== d) return null;
    if (a < 1900 || dt > new Date()) return null;
    return m[3] + '-' + m[2] + '-' + m[1];
  }

  function marcarErro(el, msg) {
    var campo = el.closest('.campo');
    if (!campo) return;
    campo.classList.add('invalido');
    el.setAttribute('aria-invalid', 'true');
    var p = $('.msg-erro', campo);
    if (!p) {
      p = document.createElement('p');
      p.className = 'msg-erro';
      p.id = el.id + '_erro';
      campo.appendChild(p);
      el.setAttribute('aria-describedby', p.id);
    }
    p.textContent = msg;
  }

  function limparErro(el) {
    var campo = el.closest('.campo');
    if (!campo || !campo.classList.contains('invalido')) return;
    campo.classList.remove('invalido');
    el.removeAttribute('aria-invalid');
    var p = $('.msg-erro', campo);
    if (p) p.remove();
    el.removeAttribute('aria-describedby');
  }

  function campoVisivel(el) {
    var cond = el.closest('.condicional');
    return !cond || !cond.hidden;
  }

  function validarEtapa(sec) {
    var primeiro = null;
    $$('input[type="text"], input[type="tel"], select', sec).forEach(function (el) {
      if (!campoVisivel(el)) return;
      limparErro(el);
      var v = el.value.trim();
      var msg = '';

      if (el.required && !v) {
        msg = el.tagName === 'SELECT' ? 'Escolha uma opção.' : 'Preencha este campo.';
      } else if (v && el.classList.contains('js-data') && !dataParaIso(v)) {
        msg = 'Use uma data real no formato DD/MM/AAAA.';
      } else if (v && el.classList.contains('js-telefone')) {
        var dig = v.replace(/\D/g, '');
        if (dig.length !== 10 && dig.length !== 11) msg = 'Informe DDD e número, ex.: (85) 98888-7777.';
      }

      if (msg) {
        marcarErro(el, msg);
        if (!primeiro) primeiro = el;
      }
    });

    if (sec.dataset.etapa === 'foto' && fotoProcessando) {
      mostrarErroGeral('Aguarde a foto terminar de carregar.');
      return false;
    }

    var extra = !primeiro && CFG.validar ? CFG.validar(sec, AJUDA) : '';
    if (extra) {
      if (extra !== true) mostrarErroGeral(extra); // true: o formulário já mostrou o aviso no lugar
      return false;
    }

    if (primeiro) {
      primeiro.focus();
      primeiro.scrollIntoView({ block: 'center' });
      return false;
    }
    return true;
  }

  // ================= Campos condicionais =================

  function atualizarCondicionais() {
    $$('.condicional').forEach(function (bloco) {
      if (!bloco.dataset.se) return; // controlado pelo formulário do EJC
      var partes = bloco.dataset.se.split('=');
      var marcado = $('input[name="' + partes[0] + '"]:checked', form);
      bloco.hidden = !marcado || marcado.value !== partes[1];
    });
  }
  form.addEventListener('change', function (e) {
    if (e.target.type === 'radio') atualizarCondicionais();
  });

  // ================= Opções do Odoo =================

  var DEMO_OPCOES = {
    comunidades: [
      { id: 1, nome: 'Matriz Nossa Senhora Aparecida' }, { id: 2, nome: 'São José' },
      { id: 3, nome: 'Santa Luzia' }, { id: 4, nome: 'São Francisco de Assis' }
    ],
    habilidades: ['Música', 'Canto', 'Cozinha', 'Decoração', 'Fotografia', 'Recepção', 'Liturgia', 'Informática', 'Transporte', 'Teatro']
      .map(function (n, i) { return { id: i + 1, nome: n }; }),
    pastorais: ['Pastoral Familiar', 'Pastoral do Batismo', 'Catequese', 'Ministério da Eucaristia', 'Pastoral da Juventude', 'Pastoral do Dízimo', 'Legião de Maria']
      .map(function (n, i) { return { id: i + 1, nome: n }; })
  };

  function carregarOpcoes() {
    var promessa = DEMO
      ? new Promise(function (r) { setTimeout(function () { r(DEMO_OPCOES); }, 300); })
      : fetch(CFG.opcoes || '/api/opcoes').then(function (res) {
          return res.json().then(function (d) {
            if (!res.ok) throw new Error(d.erro || 'Falha ao carregar');
            return d;
          });
        });

    return promessa.then(function (d) {
      var sel = $('#comunidade');
      sel.innerHTML = '<option value="">Escolha a comunidade</option>';
      d.comunidades.forEach(function (c) { sel.add(new Option(c.nome, c.id)); });
      preencherFichas($('#habilidades'), 'habilidades', d.habilidades);
      if ($('#pastorais')) preencherFichas($('#pastorais'), 'atuacao_pastoral', d.pastorais);
      if (CFG.aoCarregar) CFG.aoCarregar(d);
      // As fichas e a comunidade só existem agora: aplica o rascunho de novo
      aplicarRascunho(rascunhoInicial);
      rascunhoPronto = true;
    }).catch(function () {
      $('#comunidade').innerHTML = '<option value="">Não foi possível carregar</option>';
      ['#habilidades', '#pastorais', '#cores'].forEach(function (s) {
        if (!$(s)) return;
        $(s).innerHTML = '<p class="vazio">Não foi possível carregar a lista.</p>';
      });
      mostrarErroGeral('Não conseguimos carregar as listas de comunidades e pastorais. Verifique sua internet e <button type="button" class="resumo-editar" id="tentarDeNovo">tente de novo</button>.', true);
      $('#tentarDeNovo').addEventListener('click', function () {
        esconderErroGeral();
        carregarOpcoes();
      });
    });
  }

  function preencherFichas(alvo, nome, lista) {
    alvo.innerHTML = '';
    if (!lista.length) {
      alvo.innerHTML = '<p class="vazio">Nenhuma opção cadastrada ainda.</p>';
      return;
    }
    lista.forEach(function (item) {
      var label = document.createElement('label');
      label.className = 'ficha';
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.name = nome;
      input.value = item.id;
      var span = document.createElement('span');
      span.textContent = item.nome;
      label.appendChild(input);
      label.appendChild(span);
      alvo.appendChild(label);
    });
  }

  // ================= Rascunho (sobrevive a recarregar a página) =================

  function coletarCampos() {
    var dados = {};
    $$('input, select', form).forEach(function (el) {
      if (!el.name || el.name === 'website') return;
      if (el.type === 'checkbox') {
        if (el.closest('.fichas')) {
          dados[el.name] = dados[el.name] || [];
          if (el.checked) dados[el.name].push(el.value);
        } else {
          dados[el.name] = el.checked;
        }
      } else if (el.type === 'radio') {
        if (el.checked) dados[el.name] = el.value;
      } else if (el.type !== 'file') {
        dados[el.name] = el.value.trim();
      }
    });
    return dados;
  }

  function salvarRascunho() {
    if (!rascunhoPronto) return;
    try {
      sessionStorage.setItem(CHAVE_RASCUNHO, JSON.stringify({ campos: coletarCampos(), etapa: atual, foto: fotoDataUrl }));
    } catch (e) { /* armazenamento cheio ou bloqueado: segue sem rascunho */ }
  }

  function lerRascunho() {
    try {
      var r = JSON.parse(sessionStorage.getItem(CHAVE_RASCUNHO) || 'null');
      return r && r.campos ? r : null;
    } catch (e) { return null; }
  }

  function aplicarRascunho(r) {
    if (!r) return;
    var c = r.campos;
    $$('input, select', form).forEach(function (el) {
      if (!el.name || !(el.name in c)) return;
      var v = c[el.name];
      if (el.type === 'checkbox') el.checked = Array.isArray(v) ? v.indexOf(el.value) !== -1 : !!v;
      else if (el.type === 'radio') el.checked = el.value === v;
      else if (el.type !== 'file') el.value = v;
    });
    if (r.foto && !fotoDataUrl) definirFoto(r.foto, 'Foto mantida do preenchimento anterior.');
    atualizarCondicionais();
  }

  function limparRascunho() {
    try { sessionStorage.removeItem(CHAVE_RASCUNHO); } catch (e) { /* ignora */ }
  }

  form.addEventListener('input', salvarRascunho);
  form.addEventListener('change', salvarRascunho);

  // ================= Foto =================

  var statusFoto = $('#statusFoto');
  $$('[data-abrir]').forEach(function (b) {
    b.addEventListener('click', function () { document.getElementById(b.dataset.abrir).click(); });
  });
  ['fotoCamera', 'fotoGaleria'].forEach(function (id) {
    document.getElementById(id).addEventListener('change', function (e) {
      var arq = e.target.files && e.target.files[0];
      e.target.value = '';
      if (arq) processarFoto(arq);
    });
  });
  $('#removerFoto').addEventListener('click', function () {
    fotoDataUrl = null;
    $('#fotoPreview').hidden = true;
    $('#fotoPreview').removeAttribute('src');
    $('#molduraVazia').hidden = false;
    $('#moldura').classList.remove('com-foto');
    $('#removerFoto').hidden = true;
    statusFoto.textContent = '';
    salvarRascunho();
  });

  function definirFoto(dataUrl, mensagem) {
    fotoDataUrl = dataUrl;
    var img = $('#fotoPreview');
    img.src = dataUrl;
    img.hidden = false;
    $('#molduraVazia').hidden = true;
    $('#moldura').classList.add('com-foto');
    $('#removerFoto').hidden = false;
    statusFoto.textContent = mensagem || '';
  }

  function ehHeic(arq) {
    var t = (arq.type || '').toLowerCase();
    var n = (arq.name || '').toLowerCase();
    if (t === 'image/heic' || t === 'image/heif' || /\.hei[cf]$/.test(n)) return Promise.resolve(true);
    // iPhone às vezes manda HEIC com nome .jpg: confere os bytes do cabeçalho
    return arq.slice(0, 12).arrayBuffer().then(function (buf) {
      var b = new Uint8Array(buf);
      var ftyp = String.fromCharCode(b[4], b[5], b[6], b[7]);
      var marca = String.fromCharCode(b[8], b[9], b[10], b[11]);
      return ftyp === 'ftyp' && ['heic', 'heix', 'mif1', 'msf1', 'hevc', 'hevx'].indexOf(marca) !== -1;
    }).catch(function () { return false; });
  }

  function carregarScript(src) {
    return new Promise(function (ok, falha) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = ok;
      s.onerror = falha;
      document.head.appendChild(s);
    });
  }

  function heicParaJpeg(arq) {
    statusFoto.textContent = 'Convertendo a foto do iPhone…';
    var pronto = window.heic2any ? Promise.resolve() : carregarScript('https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js');
    return pronto.then(function () {
      return window.heic2any({ blob: arq, toType: 'image/jpeg', quality: 0.9 });
    }).then(function (r) { return Array.isArray(r) ? r[0] : r; });
  }

  function comprimir(blob) {
    return new Promise(function (ok, falha) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var w = img.naturalWidth, h = img.naturalHeight;
        if (w > FOTO_LARGURA) { h = Math.round(h * FOTO_LARGURA / w); w = FOTO_LARGURA; }
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        ok(canvas.toDataURL('image/jpeg', FOTO_QUALIDADE));
      };
      img.onerror = function () { URL.revokeObjectURL(url); falha(new Error('imagem ilegível')); };
      img.src = url;
    });
  }

  function processarFoto(arq) {
    if (fotoProcessando) return;
    fotoProcessando = true;
    statusFoto.textContent = 'Preparando a foto…';

    ehHeic(arq)
      .then(function (heic) { return heic ? heicParaJpeg(arq) : arq; })
      .then(comprimir)
      .then(function (dataUrl) {
        var kb = Math.round(dataUrl.length * 0.75 / 1024);
        definirFoto(dataUrl, 'Foto pronta (' + kb + ' KB). Ela será enviada junto com a ficha.');
        esconderErroGeral();
        salvarRascunho();
      })
      .catch(function () {
        statusFoto.textContent = 'Não foi possível abrir esta imagem. Tente outra foto ou use "Tirar foto".';
      })
      .then(function () { fotoProcessando = false; });
  }

  // ================= Revisão =================

  function textoDe(nome) {
    var el = form.elements[nome];
    return el && el.value ? el.value.trim() : '';
  }

  function marcados(nome) {
    return $$('input[name="' + nome + '"]:checked', form).map(function (cb) {
      return cb.nextElementSibling.textContent;
    });
  }

  function simNao(nome) {
    var r = $('input[name="' + nome + '"]:checked', form);
    if (!r) return '';
    return r.value === 'true' || r.value === 'Sim' ? 'Sim' : 'Não';
  }

  function sacramentos(p) {
    var s = [];
    if (form.elements[p + '_batizado'].checked) s.push('Batismo');
    if (form.elements[p + '_primeira_eucaristia'].checked) s.push('Primeira Eucaristia');
    if (form.elements[p + '_crismado'].checked) s.push('Crisma');
    return s.join(', ') || 'Nenhum marcado';
  }

  var AJUDA = { textoDe: textoDe, marcados: marcados, simNao: simNao, dataParaIso: dataParaIso, form: form, temFoto: function () { return Boolean(fotoDataUrl); } };

  function montarResumo() {
    var sel = form.elements.comunidade;
    var blocos = CFG.resumo ? CFG.resumo(AJUDA) : [
      { etapa: 'marido', titulo: 'Marido', itens: [
        ['Nome', textoDe('marido_nome')], ['Chamado de', textoDe('marido_nome_usual')],
        ['Nascimento', textoDe('marido_data_nascimento')], ['Celular', textoDe('marido_telefone') || 'Não informado'],
        ['Sacramentos', sacramentos('marido')] ] },
      { etapa: 'esposa', titulo: 'Esposa', itens: [
        ['Nome', textoDe('esposa_nome')], ['Chamada de', textoDe('esposa_nome_usual')],
        ['Nascimento', textoDe('esposa_data_nascimento')], ['Celular', textoDe('esposa_telefone') || 'Não informado'],
        ['Sacramentos', sacramentos('esposa')] ] },
      { etapa: 'endereco', titulo: 'Endereço', itens: [
        ['Endereço', textoDe('rua') + ', ' + textoDe('numero')], ['Bairro', textoDe('bairro')],
        ['Referência', textoDe('referencia') || 'Não informada'],
        ['Comunidade', sel.selectedIndex > 0 ? sel.options[sel.selectedIndex].text : ''] ] },
      { etapa: 'ecc', titulo: 'Casamento e ECC', itens: [
        ['Casados na Igreja', simNao('casamento_religioso') + (simNao('casamento_religioso') === 'Sim' && textoDe('data_casamento') ? ', em ' + textoDe('data_casamento') : '')],
        ['2ª etapa', simNao('fez_etapa_2') + (simNao('fez_etapa_2') === 'Sim' && textoDe('encontro_2_etapa') ? ' (' + textoDe('encontro_2_etapa') + ')' : '')],
        ['3ª etapa', simNao('fez_etapa_3') + (simNao('fez_etapa_3') === 'Sim' && textoDe('encontro_3_etapa') ? ' (' + textoDe('encontro_3_etapa') + ')' : '')],
        ['Círculo se reúne', simNao('circulo_ativo') || 'Não informado'],
        ['Temário', textoDe('temario') || 'Não informado'] ] },
      { etapa: 'servir', titulo: 'Habilidades e pastorais', itens: [
        ['Habilidades', marcados('habilidades').join(', ') || 'Nenhuma marcada'],
        ['Pastorais', marcados('atuacao_pastoral').join(', ') || 'Nenhuma marcada'] ] },
      { etapa: 'foto', titulo: 'Foto do casal', foto: true }
    ];

    var raiz = $('#resumo');
    raiz.innerHTML = '';
    blocos.forEach(function (b) {
      var div = document.createElement('div');
      div.className = 'resumo-bloco';
      var cab = document.createElement('div');
      cab.className = 'resumo-cab';
      var h = document.createElement('h2');
      h.textContent = b.titulo;
      var bt = document.createElement('button');
      bt.type = 'button';
      bt.className = 'resumo-editar';
      bt.textContent = 'Editar';
      bt.setAttribute('aria-label', 'Editar ' + b.titulo.toLowerCase());
      bt.addEventListener('click', function () {
        mostrarEtapa(etapas.findIndex(function (s) { return s.dataset.etapa === b.etapa; }), true);
      });
      cab.appendChild(h);
      cab.appendChild(bt);
      div.appendChild(cab);

      if (b.foto) {
        if (fotoDataUrl) {
          var img = document.createElement('img');
          img.className = 'resumo-foto';
          img.src = fotoDataUrl;
          img.alt = CFG.fotoAlt || 'Foto do casal';
          div.appendChild(img);
        } else {
          var p = document.createElement('p');
          p.className = 'dica';
          p.textContent = CFG.semFoto || 'Sem foto. Vocês podem enviar sem ela.';
          div.appendChild(p);
        }
      } else {
        var dl = document.createElement('dl');
        b.itens.forEach(function (it) {
          var dt = document.createElement('dt');
          dt.textContent = it[0];
          var dd = document.createElement('dd');
          dd.textContent = it[1];
          dl.appendChild(dt);
          dl.appendChild(dd);
        });
        div.appendChild(dl);
      }
      raiz.appendChild(div);
    });
  }

  // ================= Envio =================

  function mostrarErroGeral(msg, html) {
    if (html) erroGeral.innerHTML = msg; else erroGeral.textContent = msg;
    erroGeral.hidden = false;
    window.scrollTo(0, 0);
  }
  function esconderErroGeral() { erroGeral.hidden = true; }

  function montarPayload() {
    var c = coletarCampos();
    var p = {};
    if (CFG.payload) {
      p = CFG.payload(c, AJUDA);
      p.website = form.elements.website.value;
      if (fotoDataUrl && p.foto !== false) p.foto_base64 = fotoDataUrl.split(',')[1];
      return p;
    }
    ['marido', 'esposa'].forEach(function (q) {
      p[q + '_nome'] = c[q + '_nome'];
      p[q + '_nome_usual'] = c[q + '_nome_usual'];
      p[q + '_data_nascimento'] = dataParaIso(c[q + '_data_nascimento']);
      p[q + '_telefone'] = c[q + '_telefone'];
      p[q + '_batizado'] = !!c[q + '_batizado'];
      p[q + '_primeira_eucaristia'] = !!c[q + '_primeira_eucaristia'];
      p[q + '_crismado'] = !!c[q + '_crismado'];
    });
    p.casamento_religioso = c.casamento_religioso === 'true';
    p.data_casamento = p.casamento_religioso ? dataParaIso(c.data_casamento) : null;
    p.rua = c.rua;
    p.numero = c.numero;
    p.bairro = c.bairro;
    p.referencia = c.referencia;
    p.comunidade = c.comunidade;
    p.habilidades = c.habilidades || [];
    p.atuacao_pastoral = c.atuacao_pastoral || [];
    p.fez_etapa_2 = c.fez_etapa_2 === 'true';
    p.fez_etapa_3 = c.fez_etapa_3 === 'true';
    p.encontro_2_etapa = p.fez_etapa_2 ? c.encontro_2_etapa : '';
    p.encontro_3_etapa = p.fez_etapa_3 ? c.encontro_3_etapa : '';
    p.circulo_ativo = c.circulo_ativo || '';
    p.temario = c.temario || '';
    p.website = form.elements.website.value;
    if (fotoDataUrl) p.foto_base64 = fotoDataUrl.split(',')[1];
    return p;
  }

  function primeiraEtapaInvalida() {
    for (var i = 0; i < etapas.length - 1; i++) {
      if (!validarEtapa(etapas[i])) return i;
    }
    return -1;
  }

  function enviar() {
    if (enviando) return;
    var inval = primeiraEtapaInvalida();
    if (inval !== -1) {
      mostrarEtapa(inval, false);
      validarEtapa(etapas[inval]);
      if (erroGeral.hidden) mostrarErroGeral('Falta corrigir alguns dados nesta etapa.');
      return;
    }

    enviando = true;
    btnAvancar.disabled = true;
    btnVoltar.disabled = true;
    btnAvancar.textContent = 'Enviando…';
    esconderErroGeral();

    var req = DEMO
      ? new Promise(function (r) { setTimeout(function () { r({ ok: true, status: 200, corpo: { ok: true, id: 0 } }); }, 1200); })
      : fetch(CFG.cadastro || '/api/cadastro', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(montarPayload())
        }).then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (corpo) {
            return { ok: res.ok && corpo.ok === true, status: res.status, corpo: corpo };
          });
        });

    req.then(function (r) {
      if (!r.ok) {
        var msg = (r.corpo && r.corpo.erro) || 'Não conseguimos enviar a ficha agora. Tente de novo em instantes.';
        if (r.corpo && r.corpo.erros && r.corpo.erros.length) {
          mostrarErroGeral(escapar(msg) + '<ul>' + r.corpo.erros.map(function (e) { return '<li>' + escapar(e) + '</li>'; }).join('') + '</ul>', true);
        } else {
          mostrarErroGeral(msg);
        }
        return;
      }
      concluir(r.corpo);
    }).catch(function () {
      mostrarErroGeral('Sem conexão com a internet. Seus dados continuam aqui; tente enviar de novo quando a conexão voltar.');
    }).then(function () {
      enviando = false;
      btnAvancar.disabled = false;
      btnVoltar.disabled = false;
      if (!$('#concluido').hidden) return;
      btnAvancar.textContent = 'Enviar ficha';
    });
  }

  function escapar(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function concluir(corpo) {
    limparRascunho();
    form.hidden = true;
    nav.hidden = true;
    contador.hidden = true;
    barra.style.width = '100%';
    var aviso = $('#concluidoAviso');
    aviso.hidden = !corpo.aviso;
    aviso.textContent = corpo.aviso || '';
    var c = $('#concluido');
    c.hidden = false;
    window.scrollTo(0, 0);
    c.focus();
  }

  $('#novaFicha').addEventListener('click', function () {
    rascunhoInicial = null;
    form.reset();
    $('#removerFoto').click();
    $$('.campo.invalido input, .campo.invalido select').forEach(limparErro);
    atualizarCondicionais();
    form.hidden = false;
    nav.hidden = false;
    contador.hidden = false;
    $('#concluido').hidden = true;
    mostrarEtapa(0, true);
  });

  // ================= Início =================

  atualizarCondicionais();
  rascunhoInicial = lerRascunho();
  aplicarRascunho(rascunhoInicial);
  mostrarEtapa(rascunhoInicial && typeof rascunhoInicial.etapa === 'number' ? rascunhoInicial.etapa : 0, false);
  carregarOpcoes();
})();
