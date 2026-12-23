// Botão "Gerar PDF" no Calendário do ECC e do EJC: abre uma janela para escolher o ano (exercício) e gera o "Calendário do ano".
// O Calendário abre em lista nos dois, porque na visão de mês o Odoo não aceita botão.
// Ordem: depois de modulosEJC e telasEJC. Pode ser repetido.
window.calendarioPDF = async (ck) => {
  const log = [], um = (x) => (Array.isArray(x) ? x[0] : x), all = { context: { active_test: false } };
  const busca = async (m, d, k = {}) => um(await ck(m, 'search', [d], { ...all, ...k })) || 0;
  const grava = async (m, d, v) => { const id = await busca(m, d); if (id) { await ck(m, 'write', [[id], v]); return id; } log.push(`${m}: ${v.name}`); return um(await ck(m, 'create', [v])); };
  for (const c of [
    { app: 'ECC', model: 'x_calendario_pdf', cal: 'x_calendario', ex: 'x_exercicio_financeiro', ano: 'x_studio_ano', ini: 'x_studio_data_inicio', fim: 'x_studio_data_fim', rel: 'studio_customization.calendario_ano_ecc', ler: 19 },
    { app: 'EJC', model: 'x_ejc_calendario_pdf', cal: 'x_ejc_calendario', ex: 'x_ejc_exercicio', ano: 'x_ano', ini: 'x_data_inicio', fim: 'x_data_fim', rel: 'studio_customization.ejc_calendario_ano', ler: 25 },
  ]) {
    // ---------- janela (registro temporário) ----------
    let mid = await busca('ir.model', [['model', '=', c.model]]);
    if (!mid) { mid = um(await ck('ir.model', 'create', [{ name: `Calendário em PDF (${c.app})`, model: c.model, state: 'manual', transient: true, field_id: [[0, 0, { name: 'x_name', field_description: 'Nome', ttype: 'char', state: 'manual' }]] }])); log.push(c.model); }
    for (const g of [c.ler, 4]) await grava('ir.model.access', [['model_id', '=', mid], ['group_id', '=', g]], { name: `${c.model} ${g}`, model_id: mid, group_id: g, perm_read: true, perm_write: true, perm_create: true, perm_unlink: true });
    if (!(await busca('ir.model.fields', [['model', '=', c.model], ['name', '=', 'x_exercicio']]))) await ck('ir.model.fields', 'create', [{ model_id: mid, state: 'manual', name: 'x_exercicio', field_description: 'Ano', ttype: 'many2one', relation: c.ex, on_delete: 'cascade' }]);
    const dom = `[('${c.ano}', '>', 0), ('${c.ini}', '!=', False), ('${c.fim}', '!=', False)]`;
    const rel = await busca('ir.actions.report', [['report_name', '=', c.rel]]), cal = await busca('ir.model', [['model', '=', c.cal]]);
    if (!rel) throw new Error('relatório ' + c.rel);
    const gerar = await grava('ir.actions.server', [['name', '=', `${c.app}: gerar PDF do calendário`]], { name: `${c.app}: gerar PDF do calendário`, model_id: mid, state: 'code', group_ids: [[6, 0, [c.ler, 4]]], code: `if not record.x_exercicio:
    raise UserError("Escolha o ano.")
action = env['ir.actions.report'].sudo().browse(${rel}).report_action(record.x_exercicio.ids, config=False)
action['close_on_report_download'] = True
` });
    const form = await grava('ir.ui.view', [['name', '=', `${c.app} - Calendário em PDF`]], { name: `${c.app} - Calendário em PDF`, model: c.model, type: 'form', arch_base: `<form string="Calendário em PDF"><group><field name="x_exercicio" string="Ano" widget="selection" required="1" domain="${dom.replace('>', '&gt;')}"/></group><footer><button name="${gerar}" type="action" string="Gerar" class="btn-primary"/><button special="cancel" string="Cancelar" class="btn-secondary"/></footer></form>` });
    const abrir = await grava('ir.actions.server', [['name', '=', `${c.app}: calendário em PDF`]], { name: `${c.app}: calendário em PDF`, model_id: cal, state: 'code', group_ids: [[6, 0, [c.ler, 4]]], code: `# já sugere o ano atual; se não houver, o mais recente
exs = env['${c.ex}'].search(${dom}, order='${c.ano} desc')
if not exs:
    raise UserError("Ainda não há exercício cadastrado. Cadastre o exercício do ano, com início e fim, em Financeiro.")
atual = exs.filtered(lambda e: e.${c.ano} == datetime.date.today().year)[:1] or exs[:1]
action = {'type': 'ir.actions.act_window', 'name': 'Calendário em PDF', 'res_model': '${c.model}', 'view_mode': 'form', 'views': [(${form}, 'form')], 'target': 'new', 'context': {'default_x_exercicio': atual.id}}
` });

    // ---------- botão na lista e nos cartões ----------
    const botao = `<header><button name="${abrir}" type="action" string="Gerar PDF" icon="fa-print" class="btn-secondary" display="always"/></header>`;
    for (const [type, onde] of [['list', '/list/*[1]'], ['kanban', '/kanban/templates']]) {
      const base = await busca('ir.ui.view', [['model', '=', c.cal], ['type', '=', type], ['mode', '=', 'primary']], { order: 'priority,id', limit: 1 });
      const name = `${c.app} - Calendário: botão do PDF (${type})`;
      await grava('ir.ui.view', [['name', '=', name]], { name, model: c.cal, type, inherit_id: base, mode: 'extension', priority: 330, arch_base: `<data><xpath expr="${onde}" position="before">${botao}</xpath></data>` });
    }
    // abre em lista, onde o botão aparece (na visão de mês o Odoo não aceita botão)
    const acoes = await ck('ir.actions.act_window', 'search', [[['res_model', '=', c.cal], ['view_mode', '=like', 'calendar,%']]], all);
    if (acoes.length) { await ck('ir.actions.act_window', 'write', [acoes, { view_mode: 'list,kanban,form,calendar' }]); log.push(c.app + ': abre em lista'); }
    const sobra = await ck('ir.ui.menu', 'search', [[['name', '=', 'Calendário em PDF'], ['action', '=', `ir.actions.server,${abrir}`]]], all);
    if (sobra.length) { await ck('ir.ui.menu', 'unlink', [sobra]); log.push(c.app + ': menu removido'); }
  }
  return log;
};
