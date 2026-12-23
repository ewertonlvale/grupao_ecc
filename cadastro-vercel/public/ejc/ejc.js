/* O que muda no formulário do EJC. O resto (etapas, máscaras, foto, rascunho, envio) está em /app.js. */
(function () {
  'use strict';

  function menor(h) {
    var iso = h.dataParaIso(h.textoDe('data_nascimento'));
    if (!iso) return false;
    var p = iso.split('-').map(Number), hoje = new Date();
    var idade = hoje.getFullYear() - p[0] - ((hoje.getMonth() + 1 < p[1] || (hoje.getMonth() + 1 === p[1] && hoje.getDate() < p[2])) ? 1 : 0);
    return idade < 18;
  }
  var marcado = function (h, nome) { return h.form.elements[nome].checked; };
  var fotoLiberada = function (h) { return !menor(h) || marcado(h, 'autoriza_foto'); };
  var ou = function (v) { return v || 'Não informado'; };

  var TINTA = { Amarelo: '#F5C518', Azul: '#1E88D8', Verde: '#3E9B4F', Vermelho: '#D62F35', Laranja: '#F07F1B', Rosa: '#EE6FA8', Roxo: '#8B5BB5' };

  // Perguntas de marcar que precisam de resposta. A última opção de cada lista exclui as outras.
  var OBRIGATORIAS = [
    ['cor', 'cores', 'Escolha a cor. Se não souber, marque "Não lembro".'],
    ['habilidades', 'habilidades', 'Marque pelo menos uma ou "Nenhuma opção".'],
    ['atuacao_pastoral', 'pastorais', 'Marque pelo menos uma ou "Nenhuma pastoral".']
  ];
  var NENHUMA = 'nenhuma';

  function tirarAviso(grupo) {
    var p = grupo && grupo.querySelector('.msg-erro');
    if (p) p.remove();
  }

  function acrescentarNenhuma(id, nome, texto) {
    var alvo = document.getElementById(id), vazio = alvo.querySelector('.vazio');
    if (vazio) vazio.remove();
    var label = document.createElement('label'), input = document.createElement('input'), span = document.createElement('span');
    label.className = 'ficha';
    input.type = 'checkbox'; input.name = nome; input.value = NENHUMA;
    span.textContent = texto;
    label.appendChild(input); label.appendChild(span); alvo.appendChild(label);
  }

  document.getElementById('ficha').addEventListener('change', function (e) {
    var lista = e.target.closest('.fichas');
    if (!lista) return;
    tirarAviso(lista.closest('.grupo'));
    if (e.target.type !== 'checkbox' || !e.target.checked) return;
    var nenhuma = e.target.value === NENHUMA;
    lista.querySelectorAll('input').forEach(function (i) { if (i !== e.target && (nenhuma || i.value === NENHUMA)) i.checked = false; });
  }, true);

  window.FICHA_CONFIG = {
    rascunho: 'ejc_ficha_rascunho_v1',
    opcoes: '/api/opcoes_ejc',
    cadastro: '/api/cadastro_ejc',
    semFoto: 'Sem foto. Você pode enviar sem ela.',
    fotoAlt: 'Sua foto',

    aoCarregar: function (d) {
      document.getElementById('comunidade').add(new Option('Nenhuma das opções', NENHUMA));
      acrescentarNenhuma('habilidades', 'habilidades', 'Nenhuma opção');
      acrescentarNenhuma('pastorais', 'atuacao_pastoral', 'Nenhuma pastoral');
      var alvo = document.getElementById('cores');
      alvo.innerHTML = '';
      (d.cores || []).concat('').forEach(function (cor) {
        var label = document.createElement('label'), input = document.createElement('input'), span = document.createElement('span');
        label.className = 'ficha';
        input.type = 'radio'; input.name = 'cor'; input.value = cor;
        if (cor) {
          var bola = document.createElement('i');
          bola.className = 'bola';
          bola.style.background = TINTA[cor] || '#8A8799';
          span.appendChild(bola);
        }
        span.appendChild(document.createTextNode(cor || 'Não lembro'));
        label.appendChild(input); label.appendChild(span); alvo.appendChild(label);
      });
    },

    aoMostrar: function (sec, h) {
      document.getElementById('blocoMenor').hidden = !menor(h);
      document.getElementById('areaFoto').hidden = !fotoLiberada(h);
      document.getElementById('semFoto').hidden = fotoLiberada(h);
    },

    validar: function (sec, h) {
      if (sec.dataset.etapa === 'familia' && menor(h) && !marcado(h, 'autoriza_dados')) return 'Para menores de 18 anos, o responsável precisa autorizar o uso dos dados.';
      if (sec.dataset.etapa === 'ejc' && !/^0*[1-9]\d{0,2}\D?$/.test(h.textoDe('encontro_numero'))) return 'Informe só o número do encontro, por exemplo 14.';
      if (sec.dataset.etapa === 'ejc') {
        var primeiro = null;
        OBRIGATORIAS.forEach(function (o) {
          var grupo = document.getElementById(o[1]).closest('.grupo');
          tirarAviso(grupo);
          if (h.marcados(o[0]).length) return;
          var p = document.createElement('p');
          p.className = 'msg-erro'; p.setAttribute('role', 'alert'); p.textContent = o[2];
          grupo.appendChild(p);
          primeiro = primeiro || grupo;
        });
        if (primeiro) { primeiro.scrollIntoView({ block: 'center' }); return true; }
      }
      return '';
    },

    resumo: function (h) {
      var t = h.textoDe, sel = h.form.elements.comunidade, s = [];
      if (marcado(h, 'batizado')) s.push('Batismo');
      if (marcado(h, 'eucaristia')) s.push('Primeira Eucaristia');
      if (marcado(h, 'crismado')) s.push('Crisma');
      var familia = [['Mãe', [t('mae_nome'), t('mae_telefone')].filter(Boolean).join(', ') || 'Não informado'], ['Pai', [t('pai_nome'), t('pai_telefone')].filter(Boolean).join(', ') || 'Não informado'], ['Pais no ECC', h.simNao('pais_ecc')]];
      if (menor(h)) familia.unshift(['Responsável', t('responsavel_nome') + ', ' + t('responsavel_telefone')], ['Uso dos dados', 'Autorizado'], ['Uso da foto', marcado(h, 'autoriza_foto') ? 'Autorizado' : 'Não autorizado']);
      var blocos = [
        { etapa: 'voce', titulo: 'Você', itens: [['Nome', t('nome')], ['Chamado(a) de', t('nome_usual')], ['Nascimento', t('data_nascimento')], ['Celular', ou(t('telefone'))], ['Ocupação', ou(t('profissao'))], ['Sacramentos', s.join(', ') || 'Nenhum marcado']] },
        { etapa: 'familia', titulo: 'Família', itens: familia },
        { etapa: 'endereco', titulo: 'Endereço', itens: [['Endereço', t('rua') + ', ' + t('numero')], ['Bairro', t('bairro')], ['Referência', t('referencia') || 'Não informada'], ['Comunidade', sel.selectedIndex > 0 ? sel.options[sel.selectedIndex].text : '']] },
        { etapa: 'ejc', titulo: 'Caminhada no EJC', itens: [['Encontro que fez', t('encontro_numero')], ['Cor do círculo', h.marcados('cor')[0] || ''], ['Habilidades', h.marcados('habilidades').join(', ')], ['Pastorais', h.marcados('atuacao_pastoral').join(', ')]] }
      ];
      if (fotoLiberada(h)) blocos.push({ etapa: 'foto', titulo: 'Sua foto', foto: true });
      return blocos;
    },

    payload: function (c, h) {
      var p = {};
      ['nome', 'nome_usual', 'telefone', 'profissao', 'rua', 'numero', 'bairro', 'referencia', 'comunidade', 'mae_nome', 'mae_telefone', 'pai_nome', 'pai_telefone', 'encontro_numero'].forEach(function (k) { p[k] = c[k]; });
      ['batizado', 'eucaristia', 'crismado'].forEach(function (k) { p[k] = !!c[k]; });
      p.data_nascimento = h.dataParaIso(c.data_nascimento);
      p.pais_ecc = c.pais_ecc === 'true';
      p.habilidades = c.habilidades || [];
      p.cor = c.cor || '';
      p.pastorais = c.atuacao_pastoral || [];
      if (menor(h)) {
        p.responsavel_nome = c.responsavel_nome;
        p.responsavel_telefone = c.responsavel_telefone;
        p.autoriza_dados = !!c.autoriza_dados;
        p.autoriza_foto = !!c.autoriza_foto;
      }
      if (!fotoLiberada(h)) p.foto = false;
      return p;
    }
  };
})();
