// Exercício fechado: telas abrem só para leitura, com aviso no topo (ECC e EJC).
// Completa Encontro, Equipes, Grupão e Calendário, que já eram assim. As travas de gravação continuam nas automações.
// Ordem: por último, depois de modulosEJC e telasEJC. Pode ser repetido.
window.somenteLeitura = async (ck) => {
  const log = [], um = (x) => (Array.isArray(x) ? x[0] : x);
  const busca = async (m, d) => um(await ck(m, 'search', [d], { context: { active_test: false } }));
  const tela = async (model, type, name, arch, inherit_id) => {
    const id = await busca('ir.ui.view', [['name', '=', name], ['model', '=', model]]);
    if (id) await ck('ir.ui.view', 'write', [[id], { arch_base: arch }]);
    else { await ck('ir.ui.view', 'create', [{ name, model, type, arch_base: arch, ...(inherit_id ? { inherit_id, mode: 'extension', priority: 300 } : {}) }]); log.push(name); }
  };
  const S = (n) => `(//field[@name='${n}'][not(ancestor::field)])[1]`;
  const trava = (campos, flag) => campos.map((n) => `<xpath expr="${S(n)}" position="attributes"><attribute name="readonly">${flag}</attribute></xpath>`).join('');
  const aviso = (texto, flag, campo) => `<xpath expr="/form/sheet" position="before">${campo ? `<field name="${campo}" invisible="1"/>` : ''}<div class="alert alert-secondary mb-0 text-center" role="status" invisible="not (${flag})">${texto} somente para consulta.</div></xpath>`;
  const T = [
    ['x_lancamento_financeiro', 'x_studio_exercicio', 'Este lançamento pertence a um exercício fechado e está disponível', ['x_name', 'x_studio_tipo', 'x_studio_data', 'x_studio_caixa', 'x_studio_categoria', 'x_studio_valor', 'x_studio_evento', 'x_studio_casal', 'x_studio_comprovante', 'x_studio_observacao']],
    ['x_vigilia_encontro', 'x_studio_encontro.x_studio_exercicio', 'Esta vigília pertence a um exercício fechado e está disponível', ['x_name', 'x_studio_encontro', 'x_studio_casal', 'x_studio_participacao', 'x_studio_observacao']],
    ['x_ejc_lancamento', 'x_exercicio', 'Este lançamento pertence a um exercício fechado e está disponível', ['x_name', 'x_tipo', 'x_data', 'x_caixa', 'x_categoria', 'x_valor', 'x_evento', 'x_jovem', 'x_tios', 'x_comprovante', 'x_observacao']],
    ['x_ejc_participacao', 'x_encontro.x_exercicio', 'Esta participação pertence a um exercício fechado e está disponível', ['x_company_id', 'x_equipe', 'x_tipo', 'x_jovem', 'x_tios', 'x_palestra', 'x_papel', 'x_situacao', 'x_motivo', 'x_observacao']],
    ['x_ejc_vigilia', 'x_encontro.x_exercicio', 'Esta vigília pertence a um exercício fechado e está disponível', ['x_encontro', 'x_tipo', 'x_jovem', 'x_tios', 'x_participacao', 'x_observacao']],
    ['x_caixa_financeiro', 'x_studio_exercicio'], ['x_ejc_caixa', 'x_exercicio']
  ];
  for (const [m, caminho, texto, campos] of T) {
    const ejc = m.startsWith('x_ejc_'), p = ejc ? 'x_' : 'x_studio_', flag = p + 'exercicio_fechado', sit = `${caminho}.${p}situacao`;
    if (!(await busca('ir.model.fields', [['model', '=', m], ['name', '=', flag]]))) {
      await ck('ir.model.fields', 'create', [{ model_id: await busca('ir.model', [['model', '=', m]]), state: 'manual', name: flag, field_description: 'Exercício fechado', ttype: 'boolean', store: false, readonly: true, depends: sit, compute: `for r in self:\n    r['${flag}'] = r.sudo().${sit} == 'fechado'` }]);
      log.push(m + '.' + flag);
    }
    if (campos) {
      const base = um((await ck('ir.ui.view', 'search', [[['model', '=', m], ['type', '=', 'form'], ['inherit_id', '=', false]]], { order: 'priority,id' })));
      await tela(m, 'form', `Somente leitura em exercício fechado (${m})`, `<data>${aviso(texto, flag, flag)}${trava(campos, flag)}</data>`, base);
    } else {
      // Caixas: a lista é editável na própria linha; o formulário não existia e o Odoo mostrava um improvisado
      const lista = um((await ck('ir.ui.view', 'search', [[['model', '=', m], ['type', '=', 'list'], ['inherit_id', '=', false]]], { order: 'priority,id' })));
      const [{ arch_db }] = await ck('ir.ui.view', 'read', [[lista], ['arch_db']]);
      const nomes = [...new DOMParser().parseFromString(arch_db, 'text/xml').querySelectorAll('list > field')].filter((f) => !f.getAttribute('readonly') && !f.getAttribute('column_invisible') && !f.getAttribute('invisible')).map((f) => f.getAttribute('name')).filter((n) => !/saldo$/.test(n));
      await tela(m, 'list', `Somente leitura em exercício fechado (${m}, lista)`, `<data><xpath expr="/list/field[1]" position="before"><field name="${flag}" column_invisible="1"/></xpath>${trava(nomes, flag)}</data>`, lista);
      await tela(m, 'form', `Caixa: formulário (${m})`, `<form string="Caixa"><field name="${flag}" invisible="1"/><div class="alert alert-secondary mb-0 text-center" role="status" invisible="not ${flag}">Este caixa pertence a um exercício fechado e está disponível somente para consulta.</div><sheet><div class="oe_title"><h1><field name="x_name" required="1" placeholder="Nome do caixa" readonly="${flag}"/></h1></div><group><group><field name="${caminho}" options="{'no_create': True}" domain="[('${p}situacao', '=', 'aberto')]" readonly="${flag}"/><field name="${p}tipo" readonly="${flag}"/></group><group><field name="${p}currency_id" invisible="1"/><field name="${p}saldo" readonly="1"/></group></group><field name="${p}observacao" placeholder="Observações" readonly="${flag}"/></sheet></form>`);
    }
  }
  const E = 'x_exercicio_financeiro', F = "x_studio_situacao == 'fechado'";
  const fe = um((await ck('ir.ui.view', 'search', [[['model', '=', E], ['type', '=', 'form'], ['inherit_id', '=', false]]], { order: 'priority,id' })));
  await tela(E, 'form', `Somente leitura em exercício fechado (${E})`, `<data>${aviso('Este exercício está fechado e disponível', F)}${trava(['x_name', 'x_studio_ano', 'x_studio_encontro', 'x_studio_data_inicio', 'x_studio_data_fim', 'x_studio_saldo_inicial', 'x_studio_caixa_ids', 'x_studio_observacao'], F)}</data>`, fe);
  return log;
};
