// Patrimônio do ECC e do EJC: bens (sempre com quantidade) e empréstimos.
// As tabelas são as mesmas, mas cada movimento só vê os seus registros (regras por filial e por perfil).
// Empréstimos só no EJC (decisão do Ewerton, 23/12/2026); o ECC tem apenas o cadastro dos bens.
// Finanças e Administrador alteram; os demais perfis só consultam. Pode ser repetido.
window.patrimonio = async (ck) => {
  const log = [], um = (x) => (Array.isArray(x) ? x[0] : x), all = { context: { active_test: false } };
  const busca = async (m, d, k = {}) => um(await ck(m, 'search', [d], { ...all, ...k })) || 0;
  const B = 'x_patrimonio', E = 'x_patrimonio_emprestimo', I = 'x_patrimonio_item';
  const MOV = { ecc: { ler: 19, fin: 20, adm: 24, app: 'ECC' }, ejc: { ler: 25, fin: 29, adm: 27, app: 'EJC' } };
  if (!(await busca('ir.model.data', [['module', '=', 'studio_customization'], ['name', '=', 'grupo_ecc_financas']])))
    await ck('ir.model.data', 'create', [{ module: 'studio_customization', name: 'grupo_ecc_financas', model: 'res.groups', res_id: 20, noupdate: true }]);
  const GRUPOS = 'studio_customization.grupo_ejc_financas,base.group_system';

  // ---------- modelos, acesso e separação ----------
  const MOD = {};
  const LER = [1, 0, 0, 0], LAC = [1, 1, 1, 0], TUDO = [1, 1, 1, 1];
  const modelo = async (model, name, rotulo, empresa, fin) => {
    MOD[model] = await busca('ir.model', [['model', '=', model]]);
    if (!MOD[model]) { MOD[model] = um(await ck('ir.model', 'create', [{ name, model, state: 'manual', field_id: [[0, 0, { name: 'x_name', field_description: rotulo, ttype: 'char', state: 'manual' }]] }])); log.push('modelo ' + model); }
    const p = { 4: TUDO };
    for (const g of Object.values(MOV)) { if (model !== B && g.app === 'ECC') continue; p[g.ler] = LER; p[g.fin] = fin; p[g.adm] = TUDO; }
    for (const [g, v] of Object.entries(p)) {
      const vals = { perm_read: !!v[0], perm_write: !!v[1], perm_create: !!v[2], perm_unlink: !!v[3] }, id = await busca('ir.model.access', [['model_id', '=', MOD[model]], ['group_id', '=', +g]]);
      if (id) await ck('ir.model.access', 'write', [[id], vals]); else await ck('ir.model.access', 'create', [{ name: `${model} ${g}`, model_id: MOD[model], group_id: +g, ...vals }]);
    }
  };
  const regra = async (name, model, domain_force, groups, so_ler) => {
    const v = { name, model_id: MOD[model], domain_force, groups: [[6, 0, groups]], perm_read: true, perm_write: !so_ler, perm_create: !so_ler, perm_unlink: !so_ler };
    const id = await busca('ir.rule', [['name', '=', name]]);
    if (id) await ck('ir.rule', 'write', [[id], v]); else await ck('ir.rule', 'create', [v]);
  };
  const campo = async (model, name, field_description, ttype, x = {}) => {
    const { padrao, sel, ...v } = x;
    let id = await busca('ir.model.fields', [['model', '=', model], ['name', '=', name]]);
    if (!id) {
      if (sel) v.selection_ids = sel.map((s, i) => [0, 0, { value: s[0], name: s[1], sequence: i }]);
      if (v.compute) { v.readonly = true; v.store = !!v.store; }
      if (v.related) { v.readonly = true; v.store = false; }
      id = um(await ck('ir.model.fields', 'create', [{ model_id: MOD[model], state: 'manual', name, field_description, ttype, ...v }]));
      log.push(model + '.' + name);
    } else if (v.compute) await ck('ir.model.fields', 'write', [[id], { compute: v.compute, depends: v.depends }]);
    if (padrao !== undefined && !(await ck('ir.default', 'search_count', [[['field_id', '=', id], ['company_id', '=', false]]]))) await ck('ir.default', 'create', [{ field_id: id, json_value: JSON.stringify(padrao) }]);
  };
  await modelo(B, 'Patrimônio', 'Descrição', true, LAC);
  await modelo(E, 'Empréstimo de Patrimônio', 'Quem pegou', true, LAC);
  await modelo(I, 'Item do Empréstimo', 'Descrição', false, TUDO);

  // o ECC não acessa empréstimos
  const some = async (m, d) => { const ids = await ck(m, 'search', [d], all); if (ids.length) { await ck(m, 'unlink', [ids]); log.push(`removido ${m}: ${ids.length}`); } };
  await some('ir.model.access', [['model_id', 'in', [MOD[E], MOD[I]]], ['group_id', 'in', [19, 20, 24]]]);
  await some('ir.rule', [['model_id', 'in', [MOD[E], MOD[I]]], ['name', 'like', 'Patrimônio ECC:']]);

  // ---------- campos ----------
  const HOJE = '(datetime.datetime.now() - datetime.timedelta(hours=3)).date()';
  const ESTADO = [['novo', 'Novo'], ['bom', 'Bom'], ['regular', 'Regular'], ['ruim', 'Ruim']];
  const RESP = [['pos', 'Pós'], ['financas', 'Finanças'], ['montagem', 'Montagem'], ['ficha', 'Ficha'], ['palestra', 'Palestra']];
  const brl = await busca('res.currency', [['name', '=', 'BRL']]);
  for (const m of [B, E]) { await campo(m, 'x_active', 'Ativo', 'boolean', { padrao: true }); await campo(m, 'x_company_id', 'Grupo', 'many2one', { relation: 'res.company' }); await campo(m, 'x_observacao', 'Observações', 'text'); }
  await campo(B, 'x_codigo', 'Nº', 'integer');
  await campo(B, 'x_quantidade', 'Quantidade', 'integer', { padrao: 1 });
  await campo(B, 'x_foto', 'Foto', 'binary');
  await campo(B, 'x_estado', 'Estado', 'selection', { sel: ESTADO, padrao: 'bom' });
  // a equipe muda todo ano: o responsável é a pasta, não a pessoa
  await campo(B, 'x_equipe', 'Responsável', 'selection', { sel: RESP });
  await campo(B, 'x_origem', 'Origem', 'selection', { sel: [['compra', 'Compra'], ['doacao', 'Doação'], ['outro', 'Outra']] });
  await campo(B, 'x_data_aquisicao', 'Data de entrada', 'date');
  await campo(B, 'x_currency_id', 'Moeda', 'many2one', { relation: 'res.currency', padrao: brl });
  await campo(B, 'x_valor', 'Valor previsto (unidade)', 'monetary', { currency_field: 'x_currency_id' });
  await campo(B, 'x_data_baixa', 'Data da baixa', 'date');
  await campo(B, 'x_motivo_baixa', 'Motivo da baixa', 'char');
  await campo(E, 'x_telefone', 'Telefone', 'char');
  await campo(E, 'x_endereco', 'Endereço', 'char');
  await campo(E, 'x_paroquia', 'Paróquia', 'char');
  await campo(E, 'x_data', 'Data do empréstimo', 'date');
  await campo(E, 'x_previsao', 'Previsão de devolução', 'date');
  await campo(I, 'x_emprestimo', 'Empréstimo', 'many2one', { relation: E, required: true, on_delete: 'cascade' });
  await campo(I, 'x_bem', 'Item', 'many2one', { relation: B, required: true, on_delete: 'restrict' });
  await campo(I, 'x_quantidade', 'Quantidade', 'integer', { padrao: 1 });
  await campo(I, 'x_devolvido', 'Devolvido', 'integer');
  await campo(I, 'x_data_devolucao', 'Devolvido em', 'date');
  await campo(I, 'x_volta', 'Como voltou', 'char');
  await campo(I, 'x_pessoa', 'Quem pegou', 'char', { related: 'x_emprestimo.x_name' });
  await campo(I, 'x_data', 'Emprestado em', 'date', { related: 'x_emprestimo.x_data' });
  await campo(I, 'x_previsao', 'Previsão', 'date', { related: 'x_emprestimo.x_previsao' });
  await campo(E, 'x_itens', 'Itens', 'one2many', { relation: I, relation_field: 'x_emprestimo' });
  await campo(B, 'x_itens', 'Empréstimos', 'one2many', { relation: I, relation_field: 'x_bem' });
  await campo(B, 'x_emprestado', 'Emprestado', 'integer', { store: true, depends: 'x_itens.x_quantidade,x_itens.x_devolvido', compute: "for r in self:\n    r['x_emprestado'] = sum([i.x_quantidade - i.x_devolvido for i in r.x_itens])" });
  await campo(B, 'x_disponivel', 'Disponível', 'integer', { store: true, depends: 'x_quantidade,x_emprestado,x_data_baixa', compute: "for r in self:\n    r['x_disponivel'] = 0 if r.x_data_baixa else r.x_quantidade - r.x_emprestado" });
  await campo(B, 'x_situacao', 'Situação', 'selection', { sel: [['disponivel', 'Disponível'], ['parcial', 'Parte emprestada'], ['emprestado', 'Emprestado'], ['baixado', 'Baixado']], store: true, depends: 'x_quantidade,x_emprestado,x_data_baixa', compute: "for r in self:\n    r['x_situacao'] = 'baixado' if r.x_data_baixa else 'disponivel' if r.x_emprestado <= 0 else 'parcial' if r.x_emprestado < r.x_quantidade else 'emprestado'" });
  await campo(E, 'x_situacao', 'Situação', 'selection', { sel: [['aberto', 'Em aberto'], ['parcial', 'Devolvido em parte'], ['devolvido', 'Devolvido']], store: true, depends: 'x_itens.x_quantidade,x_itens.x_devolvido', compute: "for r in self:\n    q = sum([i.x_quantidade for i in r.x_itens])\n    d = sum([i.x_devolvido for i in r.x_itens])\n    r['x_situacao'] = 'aberto' if d <= 0 else 'parcial' if d < q else 'devolvido'" });
  await campo(E, 'x_data_devolucao', 'Devolvido em', 'date', { store: true, depends: 'x_situacao,x_itens.x_data_devolucao', compute: "for r in self:\n    datas = [i.x_data_devolucao for i in r.x_itens if i.x_data_devolucao]\n    r['x_data_devolucao'] = max(datas) if datas and r.x_situacao == 'devolvido' else False" });
  await campo(E, 'x_atrasado', 'Atrasado', 'boolean', { depends: 'x_situacao,x_previsao', compute: `for r in self:\n    r['x_atrasado'] = bool(r.x_previsao) and r.x_situacao != 'devolvido' and r.x_previsao < ${HOJE}` });
  await campo(E, 'x_resumo', 'O que pegou', 'char', { depends: 'x_itens.x_bem.x_name,x_itens.x_quantidade', compute: "for r in self:\n    r['x_resumo'] = ', '.join(['%s %s' % (i.x_quantidade, i.x_bem.x_name or '') for i in r.x_itens])" });

  await regra('Patrimônio: só da própria filial (bens)', B, "['|', ('x_company_id', '=', False), ('x_company_id', 'in', company_ids)]", []);
  await regra('Patrimônio: só da própria filial (empréstimos)', E, "['|', ('x_company_id', '=', False), ('x_company_id', 'in', company_ids)]", []);
  await regra('Patrimônio: só da própria filial (itens)', I, "['|', ('x_emprestimo.x_company_id', '=', False), ('x_emprestimo.x_company_id', 'in', company_ids)]", []);
  for (const [m, via] of [[B, ''], [E, ''], [I, 'x_emprestimo.']]) {
    for (const [mov, g] of Object.entries(MOV)) {
      if (m !== B && mov === 'ecc') continue;
      const d = `['|', ('${via}x_company_id', '=', False), ('${via}x_company_id.x_movimento', '=', '${mov}')]`;
      await regra(`Patrimônio ${g.app}: consulta (${m})`, m, d, [g.ler], true);
      await regra(`Patrimônio ${g.app}: alteração (${m})`, m, d, [g.fin, g.adm], false);
    }
    await regra(`Patrimônio: administrador do sistema (${m})`, m, "[(1, '=', 1)]", [4], false);
  }

  // ---------- regras ----------
  const auto = async (name, model, trigger, code) => {
    const a = (await ck('base.automation', 'search_read', [[['name', '=', name]]], { fields: ['action_server_ids'], ...all }))[0];
    if (a) return ck('ir.actions.server', 'write', [a.action_server_ids, { code }]);
    await ck('base.automation', 'create', [{ name, model_id: MOD[model], trigger, action_server_ids: [[0, 0, { name, model_id: MOD[model], state: 'code', code, usage: 'base_automation' }]] }]);
    log.push('regra ' + name);
  };
  // a empresa vem do menu usado (ECC ou EJC), entre as que o usuário tem selecionadas
  const empresa = `for r in records.sudo():
    if not r.x_company_id:
        mov = env.context.get('patrimonio_mov')
        emps = env.companies.sudo().filtered(lambda c: c.x_movimento == mov if mov else c.x_movimento)
        emp = env.company.sudo() if env.company.id in emps.ids else emps[:1]
        if not emp:
            raise UserError("Selecione no alto da tela a empresa do ECC ou do EJC para cadastrar o patrimônio.")
        r.write({'x_company_id': emp.id})
`;
  await auto('Patrimônio: conferir bem', B, 'on_create_or_write', empresa + `    if not r.x_codigo:
        ult = env['${B}'].sudo().with_context(active_test=False).search([('x_company_id', '=', r.x_company_id.id), ('x_codigo', '>', 0)], order='x_codigo desc', limit=1)
        r.write({'x_codigo': (ult.x_codigo or 0) + 1})
    if r.x_quantidade < 1:
        raise UserError("A quantidade precisa ser pelo menos 1. Se o item acabou ou se perdeu, informe a data e o motivo da baixa.")
    if r.x_quantidade < r.x_emprestado:
        raise UserError("%s: o total é %s e haveria %s emprestado(s). Confira as quantidades." % (r.x_name, r.x_quantidade, r.x_emprestado))
    if r.x_data_baixa and r.x_emprestado > 0:
        raise UserError("%s está emprestado. Registre a devolução antes de dar baixa." % r.x_name)
    if r.x_data_baixa and not r.x_motivo_baixa:
        raise UserError("Informe o motivo da baixa.")
`);
  await auto('Patrimônio: excluir bem', B, 'on_unlink', `for r in records.sudo():
    if r.x_itens:
        raise UserError("%s já foi emprestado e tem histórico. Em vez de excluir, informe a data e o motivo da baixa." % r.x_name)
`);
  await auto('Patrimônio: conferir empréstimo', E, 'on_create_or_write', empresa + `    if r.x_company_id.x_movimento != 'ejc':
        raise UserError("Os empréstimos são só do EJC. Selecione a empresa do EJC no alto da tela.")
    if not r.x_data:
        r.write({'x_data': ${HOJE}})
    if r.x_previsao and r.x_previsao < r.x_data:
        raise UserError("A previsão de devolução é antes da data do empréstimo.")
    if r.x_active and not r.x_itens:
        raise UserError("Inclua pelo menos um item no empréstimo.")
    for i in r.x_itens:
        if i.x_bem.x_company_id != r.x_company_id:
            raise UserError("%s é de outro grupo." % i.x_bem.x_name)
`);
  await auto('Patrimônio: excluir empréstimo', E, 'on_unlink', "# arquiva antes, para a exclusão dos itens não esbarrar na regra de ter pelo menos um item\nrecords.sudo().write({'x_active': False})\nrecords.sudo().mapped('x_itens').unlink()\n");
  await auto('Patrimônio: conferir item', I, 'on_create_or_write', `for i in records.sudo():
    b = i.x_bem
    if i.x_name != b.x_name:
        i.write({'x_name': b.x_name})
    if i.x_quantidade < 1:
        raise UserError("%s: a quantidade precisa ser pelo menos 1." % b.x_name)
    if i.x_devolvido < 0 or i.x_devolvido > i.x_quantidade:
        raise UserError("%s: o devolvido precisa ficar entre 0 e %s." % (b.x_name, i.x_quantidade))
    if b.x_data_baixa and i.x_devolvido < i.x_quantidade:
        raise UserError("%s já teve baixa e não pode ser emprestado." % b.x_name)
    if i.x_emprestimo.x_company_id and b.x_company_id != i.x_emprestimo.x_company_id:
        raise UserError("%s é de outro grupo." % b.x_name)
    if b.x_emprestado > b.x_quantidade:
        raise UserError("%s: o total é %s e haveria %s emprestado(s). Confira as quantidades." % (b.x_name, b.x_quantidade, b.x_emprestado))
    if i.x_devolvido and not i.x_data_devolucao:
        i.write({'x_data_devolucao': ${HOJE}})
    if not i.x_devolvido and i.x_data_devolucao:
        i.write({'x_data_devolucao': False})
`);

  // ---------- botões ----------
  const acao = async (name, model, code, group_ids) => {
    const v = { name, model_id: MOD[model], state: 'code', code, group_ids: [[6, 0, group_ids]] }, id = await busca('ir.actions.server', [['name', '=', name], ['model_id', '=', MOD[model]]]);
    if (id) { await ck('ir.actions.server', 'write', [[id], v]); return id; }
    return um(await ck('ir.actions.server', 'create', [v]));
  };
  const aDev = await acao('Patrimônio: devolver tudo', E, `for i in record.x_itens:
    if i.x_devolvido < i.x_quantidade:
        i.write({'x_devolvido': i.x_quantidade, 'x_data_devolucao': ${HOJE}})
`, [29, 4]);
  const aZap = await acao('Patrimônio: WhatsApp', E, `n = ''.join([c for c in (record.x_telefone or '') if c.isdigit()]).lstrip('0')
if len(n) in (12, 13) and n.startswith('55'):
    n = n[2:]
if len(n) in (8, 9):
    n = '86' + n
if len(n) == 10 and n[2] in '6789':
    n = n[:2] + '9' + n[2:]
if len(n) != 11:
    raise UserError("O telefone %s está incompleto ou não é celular. Corrija para abrir o WhatsApp." % (record.x_telefone or ''))
action = {'type': 'ir.actions.act_url', 'url': 'https://wa.me/55' + n, 'target': 'new'}
`, [25, 4]);

  // ---------- relatórios ----------
  const qweb = async (nome, arch) => {
    const key = 'studio_customization.' + nome, id = await busca('ir.ui.view', [['key', '=', key]]);
    if (id) await ck('ir.ui.view', 'write', [[id], { arch_base: arch }]); else await ck('ir.ui.view', 'create', [{ name: key, key, type: 'qweb', arch_base: arch }]);
    return key;
  };
  const papel = await busca('report.paperformat', [['name', '=', 'A4 - Report Encontro']]);
  // menu = false: só pelo botão da tela, sem aparecer na engrenagem
  const rel = async (name, model, report_name, print_report_name, menu = true) => {
    const binding_model_id = menu ? MOD[model] : false, id = await busca('ir.actions.report', [['report_name', '=', report_name]]);
    if (id) { await ck('ir.actions.report', 'write', [[id], { binding_model_id }]); return id; }
    log.push('relatório ' + name);
    return um(await ck('ir.actions.report', 'create', [{ name, model, report_name, report_type: 'qweb-pdf', paperformat_id: papel, binding_model_id, print_report_name }]));
  };
  const th = (t, w, al = 'left') => `<th style="text-align: ${al}; padding: 5px 8px; border: 0 !important; border-bottom: 1px solid #ddd !important; color: #555; font-size: 11px; text-transform: uppercase; width: ${w}%;">${t}</th>`;
  const td = (c, al = 'left') => `<td style="text-align: ${al}; padding: 5px 8px; border: 0 !important; border-bottom: 1px solid #eee !important; overflow-wrap: break-word;">${c}</td>`;
  const data = (f) => `<t t-if="${f}"><t t-esc="${f}" t-options="{'widget': 'date'}"/></t><t t-else="">—</t>`;
  const rs = (v) => `<t t-if="${v}"><t t-esc="${v}" t-options="{'widget': 'monetary', 'display_currency': _moeda}"/></t><t t-else="">—</t>`;
  const cab = (titulo, sub) => `<table t-attf-style="width: 100%; border: 0 !important; border-collapse: collapse; border-bottom: 2px solid {{_cor}} !important; margin-bottom: 14px;"><tbody style="border: 0 !important;"><tr style="border: 0 !important;"><td t-if="_emp.logo" style="border: 0 !important; width: 1%; white-space: nowrap; vertical-align: middle; padding: 0 16px 12px 0;"><img t-att-src="image_data_uri(_emp.logo)" style="height: 80px; width: auto; max-width: 160px; display: block;"/></td><td style="border: 0 !important; vertical-align: middle; padding: 0 0 12px 0;"><h2 style="color: #1F2933; margin: 0 0 4px 0; font-size: 22px;">${titulo}</h2><span style="font-size: 14px; color: #666;">${sub}</span></td></tr></tbody></table>`;
  const vars = '<t t-set="_cor" t-value="_emp.primary_color or \'#3D4B5C\'"/><t t-set="_nome" t-value="(_emp.report_header and _emp.report_header.striptags()) or _emp.name"/><t t-set="_moeda" t-value="env.ref(\'base.BRL\')"/>';
  const kBens = await qweb('patrimonio_relacao', `<t t-name="studio_customization.patrimonio_relacao"><t t-call="web.html_container"><t t-foreach="docs.mapped('x_company_id')" t-as="_emp"><t t-call="web.basic_layout">${vars}<t t-set="_bens" t-value="docs.filtered(lambda b: b.x_company_id == _emp)"/><div class="page" style="font-size: 13px; color: #333;">${cab('Relação de patrimônio', '<t t-esc="_nome"/>')}<t t-set="_usados" t-value="[b.x_equipe or False for b in _bens]"/><t t-foreach="[k for k in ['pos', 'financas', 'montagem', 'ficha', 'palestra', False] if k in _usados]" t-as="_eq"><div t-attf-style="background: #F1F3F5; border-left: 3px solid {{_cor}}; padding: 4px 10px; font-size: 14px; font-weight: 700; color: #1F2933; margin: 12px 0 6px 0; page-break-after: avoid;"><t t-esc="{'pos': 'Pós', 'financas': 'Finanças', 'montagem': 'Montagem', 'ficha': 'Ficha', 'palestra': 'Palestra'}.get(_eq, 'Sem responsável')"/></div><table style="width: 100%; border: 0 !important; border-collapse: collapse; font-size: 13px; table-layout: fixed;"><thead style="border: 0 !important;"><tr style="border: 0 !important; background: #fafafa;">${th('Nº', 6)}${th('Descrição', 37)}${th('Qtd.', 8, 'right')}<t t-if="_emp.x_movimento != 'ecc'">${th('Emprest.', 10, 'right')}</t>${th('Estado', 11)}${th('Valor un.', 13, 'right')}${th('Valor previsto', 15, 'right')}</tr></thead><tbody style="border: 0 !important;"><tr t-foreach="_bens.filtered(lambda b: (b.x_equipe or False) == _eq).sorted(lambda b: (b.x_name or '').lower())" t-as="b" style="border: 0 !important; page-break-inside: avoid;">${td('<t t-esc="b.x_codigo"/>')}${td('<t t-esc="b.x_name"/><t t-if="b.x_data_baixa"> (baixado)</t>')}${td('<t t-esc="b.x_quantidade"/>', 'right')}<t t-if="_emp.x_movimento != 'ecc'">${td('<t t-esc="b.x_emprestado or \'—\'"/>', 'right')}</t>${td('<t t-esc="{\'novo\': \'Novo\', \'bom\': \'Bom\', \'regular\': \'Regular\', \'ruim\': \'Ruim\'}.get(b.x_estado, \'—\')"/>')}${td(rs('b.x_valor'), 'right')}${td(rs('b.x_valor * b.x_quantidade'), 'right')}</tr></tbody></table></t><p style="margin-top: 14px; font-size: 13px;">Total: <strong><t t-esc="len(_bens)"/></strong> <t t-esc="'item cadastrado' if len(_bens) == 1 else 'itens cadastrados'"/>, <strong><t t-esc="sum([b.x_quantidade for b in _bens])"/></strong> <t t-esc="'unidade' if sum([b.x_quantidade for b in _bens]) == 1 else 'unidades'"/>.<br/>Valor previsto total: <strong>${rs('sum([b.x_valor * b.x_quantidade for b in _bens])')}</strong></p></div></t></t></t></t>`);
  const inf = (r, v, w) => `<td style="border: 0 !important; padding: 5px 12px 5px 0; width: ${w}%; vertical-align: top;"><span style="color: #888; display: block; font-size: 12px;">${r}</span><strong>${v}</strong></td>`;
  const assina = (t) => `<td style="border: 0 !important; width: 50%; padding: 0 20px; text-align: center;"><div style="border-top: 1px solid #333; padding-top: 5px;">${t}</div></td>`;
  const kTermo = await qweb('patrimonio_termo', `<t t-name="studio_customization.patrimonio_termo"><t t-call="web.html_container"><t t-foreach="docs" t-as="e"><t t-call="web.basic_layout"><t t-set="_emp" t-value="e.x_company_id or res_company"/>${vars}<div class="page" style="font-size: 14px; color: #333;">${cab('Termo de empréstimo', '<t t-esc="_nome"/>')}<table style="width: 100%; border: 0 !important;"><tbody style="border: 0 !important;"><tr style="border: 0 !important;">${inf('Quem pegou', '<t t-esc="e.x_name"/>', 50)}${inf('Telefone', '<t t-esc="e.x_telefone or \'—\'"/>', 50)}</tr><tr style="border: 0 !important;">${inf('Endereço', '<t t-esc="e.x_endereco or \'—\'"/>', 50)}${inf('Paróquia', '<t t-esc="e.x_paroquia or \'—\'"/>', 50)}</tr><tr style="border: 0 !important;">${inf('Data do empréstimo', data('e.x_data'), 50)}${inf('Previsão de devolução', data('e.x_previsao'), 50)}</tr></tbody></table><table style="width: 100%; border: 0 !important; border-collapse: collapse; margin-top: 16px; table-layout: fixed;"><thead style="border: 0 !important;"><tr style="border: 0 !important; background: #fafafa;">${th('Nº', 7)}${th('Item', 38)}${th('Quantidade', 14, 'right')}${th('Estado', 12)}${th('Valor un.', 14, 'right')}${th('Valor previsto', 15, 'right')}</tr></thead><tbody style="border: 0 !important;"><tr t-foreach="e.x_itens" t-as="i" style="border: 0 !important; page-break-inside: avoid;">${td('<t t-esc="i.x_bem.x_codigo"/>')}${td('<t t-esc="i.x_bem.x_name"/>')}${td('<t t-esc="i.x_quantidade"/>', 'right')}${td('<t t-esc="{\'novo\': \'Novo\', \'bom\': \'Bom\', \'regular\': \'Regular\', \'ruim\': \'Ruim\'}.get(i.x_bem.x_estado, \'—\')"/>')}${td(rs('i.x_bem.x_valor'), 'right')}${td(rs('i.x_bem.x_valor * i.x_quantidade'), 'right')}</tr></tbody></table><p style="margin-top: 10px; text-align: right;">Valor previsto total: <strong>${rs('sum([i.x_bem.x_valor * i.x_quantidade for i in e.x_itens])')}</strong></p><p t-if="e.x_observacao" style="margin-top: 12px;">Observações: <span t-esc="e.x_observacao" style="white-space: pre-wrap;"/></p><p style="margin-top: 22px;">Recebi os itens relacionados acima e me comprometo a devolvê-los até <strong>${data('e.x_previsao')}</strong>, nas mesmas condições em que os recebi.</p><table style="width: 100%; border: 0 !important; margin-top: 70px; page-break-inside: avoid;"><tbody style="border: 0 !important;"><tr style="border: 0 !important;">${assina('<t t-esc="e.x_name"/>')}${assina('Responsável pela entrega')}</tr></tbody></table></div></t></t></t></t>`);
  const rBens = await rel('Relação de patrimônio', B, kBens, "'Relação de patrimônio'", false);
  // botão no alto da lista: os marcados ou, sem marcar nada, tudo o que o filtro mostra
  const aRel = await acao('Patrimônio: relatório', B, `ids = env.context.get('active_ids') or []
B = env['${B}']
if ids:
    docs = B.browse(ids).exists()
else:
    docs = B.search(env.context.get('active_domain') or [('x_data_baixa', '=', False), ('x_company_id.x_movimento', '=', env.context.get('patrimonio_mov') or env.company.sudo().x_movimento)])
if not docs:
    raise UserError("Não há bens para o relatório.")
action = env['ir.actions.report'].sudo().browse(${rBens}).report_action(docs.ids, config=False)
`, [19, 25, 4]);
  const topo = `<header><button name="${aRel}" type="action" string="Relatório" icon="fa-print" class="btn-secondary" display="always"/></header>`;
  const kDevol = await qweb('patrimonio_termo_devolucao', `<t t-name="studio_customization.patrimonio_termo_devolucao"><t t-call="web.html_container"><t t-foreach="docs" t-as="e"><t t-call="web.basic_layout"><t t-set="_emp" t-value="e.x_company_id or res_company"/>${vars}<t t-set="_falta" t-value="sum([i.x_quantidade - i.x_devolvido for i in e.x_itens])"/><div class="page" style="font-size: 14px; color: #333;">${cab('Termo de devolução', '<t t-esc="_nome"/>')}<table style="width: 100%; border: 0 !important;"><tbody style="border: 0 !important;"><tr style="border: 0 !important;">${inf('Quem pegou', '<t t-esc="e.x_name"/>', 50)}${inf('Telefone', '<t t-esc="e.x_telefone or \'—\'"/>', 50)}</tr><tr style="border: 0 !important;">${inf('Endereço', '<t t-esc="e.x_endereco or \'—\'"/>', 50)}${inf('Paróquia', '<t t-esc="e.x_paroquia or \'—\'"/>', 50)}</tr><tr style="border: 0 !important;">${inf('Data do empréstimo', data('e.x_data'), 50)}${inf('Previsão de devolução', data('e.x_previsao'), 50)}</tr></tbody></table><table style="width: 100%; border: 0 !important; border-collapse: collapse; margin-top: 16px; table-layout: fixed;"><thead style="border: 0 !important;"><tr style="border: 0 !important; background: #fafafa;">${th('Nº', 7)}${th('Item', 31)}${th('Emprestado', 13, 'right')}${th('Devolvido', 12, 'right')}${th('Falta', 9, 'right')}${th('Devolvido em', 14)}${th('Como voltou', 14)}</tr></thead><tbody style="border: 0 !important;"><tr t-foreach="e.x_itens" t-as="i" style="border: 0 !important; page-break-inside: avoid;">${td('<t t-esc="i.x_bem.x_codigo"/>')}${td('<t t-esc="i.x_bem.x_name"/>')}${td('<t t-esc="i.x_quantidade"/>', 'right')}${td('<t t-esc="i.x_devolvido"/>', 'right')}${td('<t t-esc="(i.x_quantidade - i.x_devolvido) or \'—\'"/>', 'right')}${td(data('i.x_data_devolucao'))}${td('<t t-esc="i.x_volta or \'—\'"/>')}</tr></tbody></table><p t-if="e.x_observacao" style="margin-top: 12px;">Observações: <span t-esc="e.x_observacao" style="white-space: pre-wrap;"/></p><p style="margin-top: 22px;"><t t-if="_falta">Recebemos de volta os itens indicados acima como devolvidos. Ainda <t t-esc="'falta devolver 1 unidade' if _falta == 1 else 'faltam devolver %s unidades' % _falta"/>.</t><t t-else="">Recebemos de volta todos os itens relacionados acima. O empréstimo está encerrado.</t></p><table style="width: 100%; border: 0 !important; margin-top: 70px; page-break-inside: avoid;"><tbody style="border: 0 !important;"><tr style="border: 0 !important;">${assina('Responsável pelo recebimento')}${assina('<t t-esc="e.x_name"/>')}</tr></tbody></table></div></t></t></t></t>`);
  const rDevol = await rel('Termo de devolução', E, kDevol, "'Termo de devolução - %s' % (object.x_name or '')", false);
  const rTermo = await rel('Termo de empréstimo', E, kTermo, "'Termo de empréstimo - %s' % (object.x_name or '')");

  // ---------- telas ----------
  const tela = async (model, type, arch, sufixo = '') => {
    const name = `patrimonio.${model}.${type}${sufixo}`, id = await busca('ir.ui.view', [['name', '=', name]]);
    if (id) { await ck('ir.ui.view', 'write', [[id], { arch_base: arch }]); return id; }
    return um(await ck('ir.ui.view', 'create', [{ name, model, type, arch_base: arch, priority: sufixo ? 30 : 10 }]));
  };
  const nc = 'options="{\'no_create\': True, \'no_open\': True}"', tel = 'widget="phone" options="{\'enable_sms\': false}"', num = 'options="{\'format\': false}"';
  const fita = '<widget name="web_ribbon" title="Arquivado" bg_color="text-bg-danger" invisible="x_active"/><field name="x_active" invisible="1"/>';
  const grupoF = '<field name="x_company_id" groups="base.group_multi_company" readonly="1" invisible="not x_company_id"/>';
  const corB = 'decoration-success="x_situacao == \'disponivel\'" decoration-warning="x_situacao == \'parcial\'" decoration-danger="x_situacao == \'emprestado\'" decoration-muted="x_situacao == \'baixado\'"';
  const corE = 'decoration-info="x_situacao == \'aberto\'" decoration-warning="x_situacao == \'parcial\'" decoration-success="x_situacao == \'devolvido\'"';
  await tela(B, 'form', `<form string="Patrimônio"><sheet>${fita}<widget name="web_ribbon" title="Baixado" bg_color="text-bg-secondary" invisible="not x_data_baixa or not x_active"/><field name="x_foto" widget="image" class="oe_avatar" options="{'size': [120, 120]}"/><div class="oe_title"><h1><field name="x_name" required="1" placeholder="Descrição. Ex.: Caixa de som JBL"/></h1><div class="text-muted" invisible="not x_codigo">Nº <field name="x_codigo" readonly="1" ${num} class="oe_inline"/></div></div><group><group><field name="x_quantidade" required="1"/><field name="x_emprestado" invisible="not x_emprestado"/><field name="x_disponivel" invisible="not id"/><field name="x_situacao" widget="badge" ${corB} invisible="not id"/><field name="x_estado"/></group><group><field name="x_equipe"/>${grupoF}</group></group><notebook><page string="Origem"><group><group><field name="x_origem"/><field name="x_data_aquisicao"/></group><group><field name="x_currency_id" invisible="1"/><field name="x_valor" string="Valor previsto (unidade)"/></group></group></page><page string="Empréstimos" invisible="not id"><field name="x_itens" readonly="1"><list><field name="x_pessoa"/><field name="x_data"/><field name="x_previsao"/><field name="x_quantidade"/><field name="x_devolvido"/><field name="x_data_devolucao" optional="show"/><field name="x_volta" optional="show"/></list></field></page><page string="Observações"><field name="x_observacao" placeholder="Observações…"/></page><page string="Baixa" invisible="not id"><p class="text-muted">Preencha quando o item deixar de existir: quebrou, se perdeu ou foi doado. O histórico continua guardado. Se foi só uma parte, diminua a quantidade.</p><group><group><field name="x_data_baixa"/></group><group><field name="x_motivo_baixa" required="x_data_baixa"/></group></group></page></notebook></sheet></form>`);
  await tela(B, 'list', `<list string="Patrimônio" default_order="x_name" decoration-muted="x_data_baixa">${topo}<field name="x_codigo" ${num} width="60px"/><field name="x_name"/><field name="x_quantidade"/><field name="x_emprestado" optional="show"/><field name="x_disponivel" optional="show"/><field name="x_estado" optional="show"/><field name="x_equipe" optional="show"/><field name="x_situacao" widget="badge" ${corB}/><field name="x_data_baixa" optional="hide"/><field name="x_company_id" optional="hide" groups="base.group_multi_company"/></list>`);
  await tela(B, 'kanban', `<kanban class="o_kanban_mobile" default_order="x_name">${topo}<templates><t t-name="card" class="flex-row"><aside class="me-2" t-if="record.x_foto.raw_value"><field name="x_foto" widget="image" options="{'size': [56, 56]}"/></aside><main class="w-100"><div class="d-flex justify-content-between align-items-start gap-2"><strong class="text-truncate"><field name="x_name"/></strong><field name="x_situacao" widget="badge" ${corB}/></div><div class="small">Disponível: <field name="x_disponivel"/> de <field name="x_quantidade"/></div><div class="small text-muted" t-if="record.x_equipe.raw_value"><i class="fa fa-users me-1" title="Responsável"/><field name="x_equipe"/></div></main></t></templates></kanban>`);
  const sB = await tela(B, 'search', `<search><field name="x_name" string="Descrição"/><field name="x_codigo"/><filter name="em_uso" string="Em uso" domain="[('x_data_baixa', '=', False)]"/><filter name="baixados" string="Baixados" domain="[('x_data_baixa', '!=', False)]"/><separator/><filter name="disponiveis" string="Disponíveis" domain="[('x_disponivel', '&gt;', 0)]"/><filter name="emprestados" string="Emprestados" domain="[('x_emprestado', '&gt;', 0)]"/><separator/><filter name="arquivados" string="Arquivado" domain="[('x_active', '=', False)]"/><filter name="g_resp" string="Responsável" context="{'group_by': 'x_equipe'}"/><filter name="g_estado" string="Estado" context="{'group_by': 'x_estado'}"/></search>`);
  // ECC: só o cadastro, sem empréstimo
  const vF = await tela(B, 'form', `<form string="Patrimônio"><sheet>${fita}<widget name="web_ribbon" title="Baixado" bg_color="text-bg-secondary" invisible="not x_data_baixa or not x_active"/><field name="x_foto" widget="image" class="oe_avatar" options="{'size': [120, 120]}"/><div class="oe_title"><h1><field name="x_name" required="1" placeholder="Descrição. Ex.: Caixa de som JBL"/></h1><div class="text-muted" invisible="not x_codigo">Nº <field name="x_codigo" readonly="1" ${num} class="oe_inline"/></div></div><group><group><field name="x_quantidade" required="1"/><field name="x_estado"/></group><group><field name="x_equipe"/>${grupoF}</group></group><notebook><page string="Origem"><group><group><field name="x_origem"/><field name="x_data_aquisicao"/></group><group><field name="x_currency_id" invisible="1"/><field name="x_valor" string="Valor previsto (unidade)"/></group></group></page><page string="Observações"><field name="x_observacao" placeholder="Observações…"/></page><page string="Baixa" invisible="not id"><p class="text-muted">Preencha quando o item deixar de existir: quebrou, se perdeu ou foi doado. O histórico continua guardado. Se foi só uma parte, diminua a quantidade.</p><group><group><field name="x_data_baixa"/></group><group><field name="x_motivo_baixa" required="x_data_baixa"/></group></group></page></notebook></sheet></form>`, '.ecc');
  const vL = await tela(B, 'list', `<list string="Patrimônio" default_order="x_name" decoration-muted="x_data_baixa">${topo}<field name="x_codigo" ${num} width="60px"/><field name="x_name"/><field name="x_quantidade"/><field name="x_estado" optional="show"/><field name="x_equipe" optional="show"/><field name="x_data_baixa" optional="hide"/><field name="x_company_id" optional="hide" groups="base.group_multi_company"/></list>`, '.ecc');
  const vK = await tela(B, 'kanban', `<kanban class="o_kanban_mobile" default_order="x_name">${topo}<templates><t t-name="card" class="flex-row"><aside class="me-2" t-if="record.x_foto.raw_value"><field name="x_foto" widget="image" options="{'size': [56, 56]}"/></aside><main class="w-100"><div class="d-flex justify-content-between align-items-start gap-2"><strong class="text-truncate"><field name="x_name"/></strong></div><div class="small">Quantidade: <field name="x_quantidade"/></div><div class="small text-muted" t-if="record.x_equipe.raw_value"><i class="fa fa-users me-1" title="Responsável"/><field name="x_equipe"/></div></main></t></templates></kanban>`, '.ecc');
  const sBecc = await tela(B, 'search', `<search><field name="x_name" string="Descrição"/><field name="x_codigo"/><filter name="em_uso" string="Em uso" domain="[('x_data_baixa', '=', False)]"/><filter name="baixados" string="Baixados" domain="[('x_data_baixa', '!=', False)]"/><separator/><filter name="arquivados" string="Arquivado" domain="[('x_active', '=', False)]"/><filter name="g_resp" string="Responsável" context="{'group_by': 'x_equipe'}"/><filter name="g_estado" string="Estado" context="{'group_by': 'x_estado'}"/></search>`, '.ecc');
  await tela(E, 'form', `<form string="Empréstimo"><header><button name="${aDev}" type="action" string="Devolver tudo" class="btn-primary" groups="${GRUPOS}" invisible="not id or x_situacao == 'devolvido'" confirm="Registrar hoje a devolução de todos os itens?"/><button name="${rTermo}" type="action" string="Termo de empréstimo" class="btn-secondary" invisible="not id"/><button name="${rDevol}" type="action" string="Termo de devolução" class="btn-secondary" invisible="not id or x_situacao == 'aberto'"/><button name="${aZap}" type="action" string="WhatsApp" class="btn-secondary" icon="fa-whatsapp" title="Abrir a conversa no WhatsApp" invisible="not id or not x_telefone"/><field name="x_situacao" widget="statusbar" statusbar_visible="aberto,parcial,devolvido"/></header><sheet>${fita}<field name="x_atrasado" invisible="1"/><widget name="web_ribbon" title="Atrasado" bg_color="text-bg-danger" invisible="not x_atrasado or not x_active"/><div class="oe_title"><label for="x_name"/><h1><field name="x_name" required="1" placeholder="Nome da pessoa"/></h1></div><group><group><field name="x_telefone" required="1" ${tel}/><field name="x_endereco"/><field name="x_paroquia" placeholder="Paróquia da pessoa"/></group><group><field name="x_data" required="1"/><field name="x_previsao" required="1"/><field name="x_data_devolucao" invisible="not x_data_devolucao"/>${grupoF}</group></group><notebook><page string="Itens"><field name="x_itens"><list editable="bottom"><field name="x_bem" ${nc} required="1" domain="[('x_disponivel', '&gt;', 0)]"/><field name="x_quantidade" required="1" width="110px"/><field name="x_devolvido" width="100px"/><field name="x_data_devolucao" optional="show" width="120px"/><field name="x_volta" optional="show" placeholder="Ex.: 1 quebrado"/></list><kanban><templates><t t-name="card"><strong><field name="x_bem"/></strong><div class="small">Quantidade: <field name="x_quantidade"/> · Devolvido: <field name="x_devolvido"/></div></t></templates></kanban><form><group><field name="x_bem" ${nc} required="1" domain="[('x_disponivel', '&gt;', 0)]"/><field name="x_quantidade" required="1"/><field name="x_devolvido"/><field name="x_data_devolucao"/><field name="x_volta" placeholder="Ex.: 1 quebrado"/></group></form></field></page><page string="Observações"><field name="x_observacao" placeholder="Observações…"/></page></notebook></sheet></form>`);
  await tela(E, 'list', `<list string="Empréstimos" default_order="x_previsao" decoration-danger="x_atrasado" decoration-muted="x_situacao == 'devolvido'"><field name="x_atrasado" column_invisible="1"/><field name="x_name"/><field name="x_resumo"/><field name="x_telefone" optional="show"/><field name="x_paroquia" optional="show"/><field name="x_data" optional="show"/><field name="x_previsao"/><field name="x_data_devolucao" optional="hide"/><field name="x_situacao" widget="badge" ${corE}/><field name="x_company_id" optional="hide" groups="base.group_multi_company"/></list>`);
  await tela(E, 'kanban', `<kanban class="o_kanban_mobile" default_order="x_previsao"><field name="x_atrasado"/><templates><t t-name="card"><div class="d-flex justify-content-between align-items-start gap-2"><strong class="text-truncate"><field name="x_name"/></strong><field name="x_situacao" widget="badge" ${corE}/></div><div class="small"><field name="x_resumo"/></div><div t-attf-class="small #{record.x_atrasado.raw_value ? 'text-danger fw-bold' : 'text-muted'}"><i class="fa fa-calendar me-1" title="Previsão"/>Devolver até <field name="x_previsao"/><t t-if="record.x_atrasado.raw_value"> · atrasado</t></div></t></templates></kanban>`);
  const sE = await tela(E, 'search', `<search><field name="x_name" string="Quem pegou"/><field name="x_paroquia"/><field name="x_telefone"/><field name="x_itens" string="Item" filter_domain="[('x_itens.x_bem.x_name', 'ilike', self)]"/><filter name="abertos" string="Não devolvidos" domain="[('x_situacao', '!=', 'devolvido')]"/><filter name="atrasados" string="Atrasados" domain="[('x_situacao', '!=', 'devolvido'), ('x_previsao', '&lt;', context_today().strftime('%Y-%m-%d'))]"/><filter name="devolvidos" string="Devolvidos" domain="[('x_situacao', '=', 'devolvido')]"/><separator/><filter name="data" string="Data do empréstimo" date="x_data"/><separator/><filter name="arquivados" string="Arquivado" domain="[('x_active', '=', False)]"/><filter name="g_par" string="Paróquia" context="{'group_by': 'x_paroquia'}"/><filter name="g_sit" string="Situação" context="{'group_by': 'x_situacao'}"/></search>`);

  // ---------- campos que saíram ----------
  await some('ir.model.fields', [['model', '=', B], ['name', 'in', ['x_local', 'x_responsavel']]]);

  // ---------- menus ----------
  for (const [mov, g] of Object.entries(MOV)) {
    const raiz = await busca('ir.ui.menu', [['name', '=', g.app], ['parent_id', '=', false]]);
    let pai = await busca('ir.ui.menu', [['name', '=', 'Patrimônio'], ['parent_id', '=', raiz]]);
    if (!pai) { pai = um(await ck('ir.ui.menu', 'create', [{ name: 'Patrimônio', parent_id: raiz, sequence: 6 }])); log.push('menu ' + g.app); }
    const lista = [['Bens', B, mov === 'ecc' ? sBecc : sB, `{'patrimonio_mov': '${mov}', 'search_default_em_uso': 1}`, 'Cadastre os bens e materiais, com a quantidade de cada um.'], ['Empréstimos', E, sE, `{'patrimonio_mov': '${mov}', 'search_default_abertos': 1, 'default_x_data': context_today().strftime('%Y-%m-%d')}`, 'Registre quem pegou, o que levou e quando vai devolver.']];
    if (mov === 'ecc') lista.pop();
    for (const [i, [nome, res_model, search_view_id, context, dica]] of lista.entries()) {
      const name = `${nome} do ${g.app}`, v = { name, res_model, view_mode: 'list,kanban,form', search_view_id, context, domain: `[('x_company_id.x_movimento', '=', '${mov}')]`, help: `<p class="o_view_nocontent_smiling_face">Nenhum registro ainda</p><p>${dica}</p>` };
      let a = await busca('ir.actions.act_window', [['name', '=', name], ['res_model', '=', res_model]]);
      if (a) await ck('ir.actions.act_window', 'write', [[a], v]); else a = um(await ck('ir.actions.act_window', 'create', [v]));
      if (mov === 'ecc') { // um item só: o menu Patrimônio abre direto os bens
        await ck('ir.actions.act_window', 'write', [[a], { view_ids: [[5, 0, 0], ...[['list', vL], ['kanban', vK], ['form', vF]].map(([view_mode, view_id], sequence) => [0, 0, { view_mode, view_id, sequence }])] }]);
        await some('ir.ui.menu', [['parent_id', '=', pai]]);
        await ck('ir.ui.menu', 'write', [[pai], { action: `ir.actions.act_window,${a}` }]);
        await some('ir.actions.act_window', [['name', '=', 'Empréstimos do ECC'], ['res_model', '=', E]]);
      } else if (!(await busca('ir.ui.menu', [['name', '=', nome], ['parent_id', '=', pai]]))) await ck('ir.ui.menu', 'create', [{ name: nome, parent_id: pai, sequence: i + 1, action: `ir.actions.act_window,${a}` }]);
    }
  }
  return log;
};
