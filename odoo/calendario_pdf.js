// Botão "Gerar PDF" no Calendário do ECC e do EJC: abre uma janela para escolher o ano (exercício), o modelo
// (completo ou simplificado, em tabela) e os tipos de evento que entram.
// O Calendário abre em lista nos dois, porque na visão de mês o Odoo não aceita botão.
// Também cria o tipo "Reunião" no ECC. Ordem: depois de modulosEJC e telasEJC. Pode ser repetido.
window.calendarioPDF = async (ck) => {
  const log = [], um = (x) => (Array.isArray(x) ? x[0] : x), all = { context: { active_test: false } };
  const busca = async (m, d, k = {}) => um(await ck(m, 'search', [d], { ...all, ...k })) || 0;
  const grava = async (m, d, v) => { const id = await busca(m, d); if (id) { await ck(m, 'write', [[id], v]); return id; } log.push(`${m}: ${v.name}`); return um(await ck(m, 'create', [v])); };
  const qweb = async (nome, arch_base) => { const key = 'studio_customization.' + nome; await grava('ir.ui.view', [['key', '=', key]], { name: key, key, type: 'qweb', arch_base }); return key; };

  // ---------- tipo "Reunião" no ECC ----------
  const tipoECC = await busca('ir.model.fields', [['model', '=', 'x_calendario'], ['name', '=', 'x_studio_tipo_de_evento']]);
  if (!(await busca('ir.model.fields.selection', [['field_id', '=', tipoECC], ['value', '=', 'Reunião']]))) { await ck('ir.model.fields.selection', 'create', [{ field_id: tipoECC, value: 'Reunião', name: 'Reunião', sequence: 6 }]); log.push('tipo Reunião no ECC'); }
  const busBase = await busca('ir.ui.view', [['model', '=', 'x_calendario'], ['type', '=', 'search'], ['mode', '=', 'primary']]);
  await grava('ir.ui.view', [['name', '=', 'ECC - Calendário: filtro Reunião']], { name: 'ECC - Calendário: filtro Reunião', model: 'x_calendario', type: 'search', inherit_id: busBase, mode: 'extension', priority: 330, arch_base: `<data><xpath expr="//filter[@name='studio_filter_2cf_1jiap5jgo']" position="after"><filter name="reuniao" string="Reunião" domain="[('x_studio_tipo_de_evento', '=', 'Reunião')]"/></xpath></data>` });

  const papelCompleto = await busca('report.paperformat', [['name', 'like', 'Calendário ECC']]);
  const papelSimples = await grava('report.paperformat', [['name', '=', 'A4 - Calendário simplificado']], { name: 'A4 - Calendário simplificado', format: 'A4', orientation: 'Portrait', margin_top: 10, margin_bottom: 8, margin_left: 18, margin_right: 18, header_spacing: 0, header_line: false, dpi: 90 });

  for (const c of [
    { app: 'ECC', extenso: 'ENCONTRO DE CASAIS COM CRISTO – ECC', model: 'x_calendario_pdf', cal: 'x_calendario', ex: 'x_exercicio_financeiro', p: 'x_studio_', completo: 'calendario_ano_ecc', ler: 19, tipos: ['Missa', 'Grupão', 'Encontro', 'Reunião', 'Arraial', 'Evento', 'Paróquia'] },
    { app: 'EJC', extenso: 'ENCONTRO DE JOVENS COM CRISTO – EJC', model: 'x_ejc_calendario_pdf', cal: 'x_ejc_calendario', ex: 'x_ejc_exercicio', p: 'x_', completo: 'ejc_calendario_ano', ler: 25, tipos: ['Missa', 'Encontro', 'Reunião', 'Retiro', 'Arraial', 'Evento', 'Paróquia'] },
  ]) {
    const { p } = c, ano = p + 'ano', ini = p + 'data_inicio', fim = p + 'data_fim', tipo = p + 'tipo_de_evento';
    const cTipo = (t) => 'x_tipo_' + t.normalize('NFD').replace(/[^A-Za-z]/g, '').toLowerCase();

    // ---------- janela (registro temporário) ----------
    let mid = await busca('ir.model', [['model', '=', c.model]]);
    if (!mid) { mid = um(await ck('ir.model', 'create', [{ name: `Calendário em PDF (${c.app})`, model: c.model, state: 'manual', transient: true, field_id: [[0, 0, { name: 'x_name', field_description: 'Nome', ttype: 'char', state: 'manual' }]] }])); log.push(c.model); }
    for (const g of [c.ler, 4]) await grava('ir.model.access', [['model_id', '=', mid], ['group_id', '=', g]], { name: `${c.model} ${g}`, model_id: mid, group_id: g, perm_read: true, perm_write: true, perm_create: true, perm_unlink: true });
    const campo = async (name, field_description, ttype, v = {}) => { if (!(await busca('ir.model.fields', [['model', '=', c.model], ['name', '=', name]]))) { await ck('ir.model.fields', 'create', [{ model_id: mid, state: 'manual', name, field_description, ttype, ...v }]); log.push(c.model + '.' + name); } };
    await campo('x_exercicio', 'Ano', 'many2one', { relation: c.ex, on_delete: 'cascade' });
    await campo('x_modelo', 'Modelo', 'selection', { selection_ids: [['completo', 'Completo (mês a mês, com calendário)'], ['simples', 'Simplificado (tabela em uma página)']].map(([value, name], sequence) => [0, 0, { value, name, sequence }]) });
    for (const t of c.tipos) await campo(cTipo(t), t === 'Arraial' ? 'Arraiá' : t, 'boolean');

    // ---------- modelo completo: respeita os tipos escolhidos ----------
    const [v] = await ck('ir.ui.view', 'search_read', [[['key', '=', 'studio_customization.' + c.completo]]], { fields: ['arch_db'] });
    let a = v.arch_db;
    if (!a.includes('tipos_escolhidos')) {
      a = a.replace(/(<t t-set="eventos" t-value="[^"]*"\/>)/, `$1\n<t t-if="tipos_escolhidos" t-set="eventos" t-value="eventos.filtered(lambda e: not e.${tipo} or e.${tipo} in tipos_escolhidos)"/>`);
      if (c.app === 'ECC') a = a.replace("'Paróquia': 'paroquia'}", "'Paróquia': 'paroquia', 'Reunião': 'reuniao'}").replace("'outro': '#888888'", "'reuniao': '#0E7C86', 'outro': '#888888'").replace("'outro': '#F7F7F7'", "'reuniao': '#EFF9FA', 'outro': '#F7F7F7'").replace("('paroquia', 'Paróquia')]", "('reuniao', 'Reunião'), ('paroquia', 'Paróquia')]");
      a = a.replace(/<t t-foreach="(\[\('evento'[^"]*\])" t-as="lg">/, '<t t-foreach="[l for l in $1 if not tipos_escolhidos or l[1] in tipos_escolhidos]" t-as="lg">');
      if ((a.match(/tipos_escolhidos/g) || []).length < 4) throw new Error('modelo completo mudou: ' + c.completo);
      await ck('ir.ui.view', 'write', [[v.id], { arch_base: a }]); log.push('completo ' + c.app);
    }
    const lista = `[t for t in [${c.tipos.map((t) => `'${t}' if w.${cTipo(t)} else ''`).join(', ')}] if t]`;
    const kCompleto = await qweb(`calendario_pdf_completo_${c.app.toLowerCase()}`, `<t t-name="studio_customization.calendario_pdf_completo_${c.app.toLowerCase()}"><t t-set="w" t-value="docs[:1]"/><t t-set="tipos_escolhidos" t-value="${lista}"/><t t-set="docs" t-value="w.x_exercicio"/><t t-call="studio_customization.${c.completo}"/></t>`);

    // ---------- modelo simplificado: tabela Mês / Data / Atividade ----------
    const b = 'border: 1px solid #000 !important;';
    const kSimples = await qweb(`calendario_pdf_simples_${c.app.toLowerCase()}`, `<t t-name="studio_customization.calendario_pdf_simples_${c.app.toLowerCase()}"><t t-call="web.html_container"><t t-foreach="docs" t-as="w"><t t-call="web.basic_layout"><t t-set="o" t-value="w.x_exercicio"/><t t-set="_emp" t-value="o.${p}company_id or res_company"/><t t-set="tipos_escolhidos" t-value="${lista}"/><t t-set="_mes" t-value="['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']"/><t t-set="_abr" t-value="['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']"/><t t-set="eventos" t-value="o.env['${c.cal}'].search([('${p}date', '&gt;=', o.${ini}), ('${p}date', '&lt;=', o.${fim}), ('${p}company_id', '=', o.${p}company_id.id), '|', ('${tipo}', '=', False), ('${tipo}', 'in', tipos_escolhidos)], order='${p}date, ${p}sequence, id')"/><t t-set="_letra" t-value="15 if len(eventos) &lt;= 42 else 14 if len(eventos) &lt;= 50 else 13 if len(eventos) &lt;= 58 else 12"/><div class="page" t-attf-style="font-family: 'Times New Roman', 'Liberation Serif', 'Tinos', serif; font-size: {{_letra}}px; color: #000; line-height: 1.15;"><table style="width: 100%; border: 0 !important; margin-bottom: 10px;"><tbody style="border: 0 !important;"><tr style="border: 0 !important;"><td style="border: 0 !important; width: 16%; text-align: center; vertical-align: middle; padding: 0;"><img t-if="_emp.logo" t-att-src="image_data_uri(_emp.logo)" style="height: 92px; width: auto; max-width: 120px;"/></td><td style="border: 0 !important; text-align: center; vertical-align: middle; padding: 0; font-size: 17px; font-weight: 700; line-height: 1.3;"><div style="font-family: Arial, 'Liberation Sans', sans-serif;"><t t-esc="((_emp.report_header and _emp.report_header.striptags()) or _emp.name).upper()"/></div><div style="font-family: Arial, 'Liberation Sans', sans-serif;">${c.extenso}</div><div style="font-size: 19px;">CALENDÁRIO DE ATIVIDADES – <t t-esc="o.${ano}"/></div></td><td style="border: 0 !important; width: 16%;"/></tr></tbody></table><p t-if="not eventos" style="text-align: center;">Nenhum evento dos tipos escolhidos neste ano.</p><table t-if="eventos" style="width: 100%; border-collapse: collapse; table-layout: fixed; ${b}"><thead><tr><th style="${b} width: 17%; text-align: center; font-weight: 700; padding: 1px 4px;">Mês</th><th style="${b} width: 21%; text-align: center; font-weight: 700; padding: 1px 4px;">Data</th><th style="${b} text-align: center; font-weight: 700; padding: 1px 4px;">Atividade</th></tr></thead><tbody t-foreach="sorted(set([(e.${p}date.year, e.${p}date.month) for e in eventos]))" t-as="_m" style="page-break-inside: avoid; border: 0 !important;"><t t-set="_do_mes" t-value="[e for e in eventos if (e.${p}date.year, e.${p}date.month) == _m]"/><tr t-foreach="_do_mes" t-as="e" style="page-break-inside: avoid;"><td t-if="e == _do_mes[0]" t-att-rowspan="len(_do_mes)" style="${b} text-align: center; vertical-align: middle; padding: 1px 4px;"><t t-esc="_mes[_m[1] - 1]"/></td><t t-set="_i" t-value="e.${p}date"/><t t-set="_f" t-value="e.${p}data_fim"/><td style="${b} text-align: center; padding: 1px 4px;"><t t-if="_f and _f &gt; _i and _f.month == _i.month"><t t-esc="'%02d a %02d/%s' % (_i.day, _f.day, _abr[_f.month - 1])"/></t><t t-elif="_f and _f &gt; _i"><t t-esc="'%02d/%s a %02d/%s' % (_i.day, _abr[_i.month - 1], _f.day, _abr[_f.month - 1])"/></t><t t-else=""><t t-esc="'%02d/%s' % (_i.day, _abr[_i.month - 1])"/></t></td><td style="${b} padding: 1px 6px;"><t t-esc="e.x_name"/></td></tr></tbody></table></div></t></t></t></t>`);
    const rel = (nome, report_name, paperformat_id) => grava('ir.actions.report', [['report_name', '=', report_name]], { name: nome, model: c.model, report_name, report_type: 'qweb-pdf', paperformat_id, print_report_name: `'Calendário ${c.app} - %s' % (object.x_exercicio.${ano} or '')` });
    const rCompleto = await rel(`Calendário completo (${c.app})`, kCompleto, papelCompleto), rSimples = await rel(`Calendário simplificado (${c.app})`, kSimples, papelSimples);

    // ---------- botões ----------
    const cal = await busca('ir.model', [['model', '=', c.cal]]), dom = `[('${ano}', '>', 0), ('${ini}', '!=', False), ('${fim}', '!=', False)]`;
    const gerar = await grava('ir.actions.server', [['name', '=', `${c.app}: gerar PDF do calendário`]], { name: `${c.app}: gerar PDF do calendário`, model_id: mid, state: 'code', group_ids: [[6, 0, [c.ler, 4]]], code: `if not record.x_exercicio:
    raise UserError("Escolha o ano.")
if not any([${c.tipos.map((t) => `record.${cTipo(t)}`).join(', ')}]):
    raise UserError("Marque pelo menos um tipo de evento.")
action = env['ir.actions.report'].sudo().browse(${rSimples} if record.x_modelo == 'simples' else ${rCompleto}).report_action(record.ids, config=False)
action['close_on_report_download'] = True
` });
    const meio = Math.ceil(c.tipos.length / 2), marca = (l) => `<group>${l.map((t) => `<field name="${cTipo(t)}"/>`).join('')}</group>`;
    const form = await grava('ir.ui.view', [['name', '=', `${c.app} - Calendário em PDF`]], { name: `${c.app} - Calendário em PDF`, model: c.model, type: 'form', arch_base: `<form string="Calendário em PDF"><group><field name="x_exercicio" string="Ano" widget="selection" required="1" domain="${dom.replace('>', '&gt;')}"/><field name="x_modelo" widget="radio" required="1"/></group><separator string="Tipos de evento que entram"/><group>${marca(c.tipos.slice(0, meio))}${marca(c.tipos.slice(meio))}</group><footer><button name="${gerar}" type="action" string="Gerar" class="btn-primary"/><button special="cancel" string="Cancelar" class="btn-secondary"/></footer></form>` });
    const abrir = await grava('ir.actions.server', [['name', '=', `${c.app}: calendário em PDF`]], { name: `${c.app}: calendário em PDF`, model_id: cal, state: 'code', group_ids: [[6, 0, [c.ler, 4]]], code: `# já sugere o ano atual; se não houver, o mais recente
exs = env['${c.ex}'].search(${dom}, order='${ano} desc')
if not exs:
    raise UserError("Ainda não há exercício cadastrado. Cadastre o exercício do ano, com início e fim, em Encontro > Exercícios.")
atual = exs.filtered(lambda e: e.${ano} == datetime.date.today().year)[:1] or exs[:1]
action = {'type': 'ir.actions.act_window', 'name': 'Calendário em PDF', 'res_model': '${c.model}', 'view_mode': 'form', 'views': [(${form}, 'form')], 'target': 'new', 'context': {'default_x_exercicio': atual.id, 'default_x_modelo': 'completo', ${c.tipos.map((t) => `'default_${cTipo(t)}': True`).join(', ')}}}
` });
    const botao = `<header><button name="${abrir}" type="action" string="Gerar PDF" icon="fa-print" class="btn-secondary" display="always"/></header>`;
    for (const [type, onde] of [['list', '/list/*[1]'], ['kanban', '/kanban/templates']]) {
      const base = await busca('ir.ui.view', [['model', '=', c.cal], ['type', '=', type], ['mode', '=', 'primary']], { order: 'priority,id', limit: 1 });
      const name = `${c.app} - Calendário: botão do PDF (${type})`;
      await grava('ir.ui.view', [['name', '=', name]], { name, model: c.cal, type, inherit_id: base, mode: 'extension', priority: 330, arch_base: `<data><xpath expr="${onde}" position="before">${botao}</xpath></data>` });
    }
    const acoes = await ck('ir.actions.act_window', 'search', [[['res_model', '=', c.cal], ['view_mode', '=like', 'calendar,%']]], all);
    if (acoes.length) { await ck('ir.actions.act_window', 'write', [acoes, { view_mode: 'list,kanban,form,calendar' }]); log.push(c.app + ': abre em lista'); }
  }
  return log;
};
