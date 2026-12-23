// Módulos do EJC: exercícios, calendário, financeiro, palestras, vigília, suplentes, fichas e relatórios.
// Tudo em modelos x_ejc_*, separados do ECC. As telas e o PDF do financeiro são copiados dos do ECC, trocando os nomes.
// Ordem: modulosEJC(ck) -> telasEJC(ck) -> menusEJC(ck) -> modulosEJC(ck) de novo, para a trava vigiar os campos criados pelas telas.
// Pode ser repetido.
(() => {
  const um = (x) => (Array.isArray(x) ? x[0] : x);
  // nomes do ECC -> nomes do EJC
  const DE = { x_exercicio_financeiro: 'x_ejc_exercicio', x_caixa_financeiro: 'x_ejc_caixa', x_lancamento_financeiro: 'x_ejc_lancamento', x_categoria_financeira: 'x_ejc_categoria', x_calendario: 'x_ejc_calendario', x_encontro: 'x_ejc_encontro' };
  const S = (t) => { t = t || ''; for (const k in DE) t = t.replace(new RegExp('\\b' + k + '\\b', 'g'), DE[k]); return t.replace(/x_studio_/g, 'x_'); };
  const ler = (ck, m, d, fields, k = {}) => ck(m, 'search_read', [d], { fields, ...k });
  const busca = async (ck, m, d, k = {}) => um(await ck(m, 'search', [d], k)) || 0;

  window.modulosEJC = async (ck) => {
    const log = [];
    const MOD = Object.fromEntries((await ler(ck, 'ir.model', [['model', 'like', 'x_ejc%']], ['model'])).map((m) => [m.model, m.id]));
    const padrao = async (field_id, v) => { if (!(await ck('ir.default', 'search_count', [[['field_id', '=', field_id], ['company_id', '=', false]]]))) await ck('ir.default', 'create', [{ field_id, json_value: JSON.stringify(v) }]); };
    const campo = async (model, name, field_description, ttype, x = {}) => {
      const { padrao: p, sel, ...v } = x;
      let id = await busca(ck, 'ir.model.fields', [['model', '=', model], ['name', '=', name]]);
      if (!id) {
        if (sel) v.selection_ids = sel.map((s, i) => [0, 0, { value: s[0], name: s[1], sequence: i }]);
        if (v.compute) { v.readonly = true; v.store = !!v.store; }
        if (v.related) { v.readonly = true; v.store = false; }
        id = um(await ck('ir.model.fields', 'create', [{ model_id: MOD[model], state: 'manual', name, field_description, ttype, ...v }]));
        log.push(model + '.' + name);
      }
      if (p !== undefined) await padrao(id, p);
      return id;
    };
    // acesso: consulta lê; edição e administrador conforme o cadastro
    const LER = [1, 0, 0, 0], ED = [1, 1, 1, 0], TUDO = [1, 1, 1, 1];
    const modelo = async (model, name, acesso, { conversa = false, empresa = true } = {}) => {
      if (!MOD[model]) {
        MOD[model] = um(await ck('ir.model', 'create', [{ name, model, state: 'manual', is_mail_thread: conversa, field_id: [[0, 0, { name: 'x_name', field_description: 'Descrição', ttype: 'char', state: 'manual' }]] }]));
        log.push('modelo ' + model);
      }
      for (const [g, p] of Object.entries({ 4: TUDO, ...acesso })) if (!(await ck('ir.model.access', 'search_count', [[['model_id', '=', MOD[model]], ['group_id', '=', +g]]])))
        await ck('ir.model.access', 'create', [{ name: model + ' ' + g, model_id: MOD[model], group_id: +g, perm_read: !!p[0], perm_write: !!p[1], perm_create: !!p[2], perm_unlink: !!p[3] }]);
      await campo(model, 'x_active', 'Ativo', 'boolean', { padrao: true });
      await campo(model, 'x_sequence', 'Sequência', 'integer', { padrao: 10 });
      if (empresa) {
        await campo(model, 'x_company_id', 'Grupo', 'many2one', { relation: 'res.company' });
        const nome = `EJC: só da própria filial (${model})`;
        if (!(await busca(ck, 'ir.rule', [['name', '=', nome]]))) await ck('ir.rule', 'create', [{ name: nome, model_id: MOD[model], domain_force: "['|', ('x_company_id', '=', False), ('x_company_id', 'in', company_ids)]" }]);
      }
    };
    const auto = async (name, model, trigger, code, x = {}) => {
      const a = (await ler(ck, 'base.automation', [['name', '=', name]], ['action_server_ids'], { context: { active_test: false } }))[0];
      if (a) { await ck('ir.actions.server', 'write', [a.action_server_ids, { code }]); if (Object.keys(x).length) await ck('base.automation', 'write', [[a.id], x]); return; }
      await ck('base.automation', 'create', [{ name, model_id: MOD[model], trigger, ...x, action_server_ids: [[0, 0, { name, model_id: MOD[model], state: 'code', code, usage: 'base_automation' }]] }]);
      log.push('regra ' + name);
    };
    const acao = async (name, model, code) => {
      const id = await busca(ck, 'ir.actions.server', [['name', '=', name], ['model_id', '=', MOD[model]]]);
      if (id) { await ck('ir.actions.server', 'write', [[id], { code }]); return id; }
      return um(await ck('ir.actions.server', 'create', [{ name, model_id: MOD[model], state: 'code', code }]));
    };
    const tela = async (model, type, arch, sufixo = '', priority = 10) => {
      const name = `ejc.${model}.${type}${sufixo}`, id = await busca(ck, 'ir.ui.view', [['name', '=', name], ['model', '=', model]]);
      if (id) { await ck('ir.ui.view', 'write', [[id], { arch_base: arch }]); return id; }
      return um(await ck('ir.ui.view', 'create', [{ name, model, type, arch_base: arch, priority }]));
    };

    // ---------- Modelos ----------
    const so = { 25: LER, 27: TUDO }, ed = { 25: LER, 26: ED, 27: TUDO }, livre = { 25: LER, 26: TUDO };
    await modelo('x_ejc_exercicio', 'Exercício EJC', so, { conversa: true });
    await modelo('x_ejc_categoria', 'Categoria Financeira EJC', so, { empresa: false });
    await modelo('x_ejc_caixa', 'Caixa EJC', so);
    await modelo('x_ejc_calendario', 'Calendário EJC', livre, { conversa: true });
    await modelo('x_ejc_lancamento', 'Lançamento EJC', so, { conversa: true });
    await modelo('x_ejc_palestra', 'Palestra EJC', so, { empresa: false });
    await modelo('x_ejc_vigilia', 'Vigília EJC', livre);
    await modelo('x_ejc_ficha', 'Ficha Cadastral EJC', ed, { conversa: true });

    // ---------- Campos do financeiro, copiados do ECC ----------
    const FIN = ['x_exercicio_financeiro', 'x_categoria_financeira', 'x_caixa_financeiro', 'x_lancamento_financeiro'];
    const brl = await busca(ck, 'res.currency', [['name', '=', 'BRL']]);
    for (const m of [...FIN.map((f) => DE[f]).filter((m) => m !== 'x_ejc_categoria')]) await campo(m, 'x_currency_id', 'Moeda', 'many2one', { relation: 'res.currency', padrao: brl });
    // calendário e vínculos antes, porque as listas do exercício dependem deles
    await campo('x_ejc_calendario', 'x_date', 'Data', 'date');
    await campo('x_ejc_calendario', 'x_data_fim', 'Data Fim', 'date');
    await campo('x_ejc_calendario', 'x_tipo_de_evento', 'Tipo de Evento', 'selection', { sel: ['Missa', 'Encontro', 'Reunião', 'Retiro', 'Evento', 'Arraial', 'Paróquia'].map((v) => [v, v]) });
    await campo('x_ejc_calendario', 'x_encontro', 'Encontro', 'many2one', { relation: 'x_ejc_encontro' });
    await campo('x_ejc_calendario', 'x_exercicio', 'Exercício', 'many2one', { relation: 'x_ejc_exercicio' });
    await campo('x_ejc_encontro', 'x_exercicio', 'Exercício', 'many2one', { relation: 'x_ejc_exercicio' });
    const campos = await ler(ck, 'ir.model.fields', [['model', 'in', FIN], ['state', '=', 'manual']], ['model', 'name', 'field_description', 'ttype', 'relation', 'relation_field', 'compute', 'depends', 'store', 'required'], { order: 'id' });
    const PULA = ['x_name', 'x_active', 'x_studio_sequence', 'x_studio_company_id', 'x_studio_currency_id', 'x_studio_casal', 'x_studio_grupao_ids'];
    const peso = (f) => (f.compute ? (f.name === 'x_studio_exercicio' ? 1.5 : 3) : f.ttype === 'one2many' ? 2 : f.ttype === 'many2one' ? 1 : 0);
    const PADRAO = { 'x_exercicio_financeiro.x_studio_situacao': 'aberto', 'x_lancamento_financeiro.x_studio_tipo': 'entrada', 'x_caixa_financeiro.x_studio_tipo': 'dinheiro' };
    for (const f of campos.filter((c) => !PULA.includes(c.name)).sort((a, b) => peso(a) - peso(b) || a.id - b.id)) {
      const x = {};
      if (f.relation) x.relation = S(f.relation);
      if (f.relation_field) x.relation_field = S(f.relation_field);
      if (f.compute) { x.compute = S(f.compute); x.depends = S(f.depends || ''); x.store = f.store; }
      if (f.required && !f.compute) { x.required = true; if (f.ttype === 'many2one') x.on_delete = 'restrict'; }
      if (f.ttype === 'monetary') x.currency_field = 'x_currency_id';
      if (f.ttype === 'selection') x.sel = (await ler(ck, 'ir.model.fields.selection', [['field_id', '=', f.id]], ['value', 'name'], { order: 'sequence,id' })).map((s) => [s.value, s.name]);
      const p = PADRAO[f.model + '.' + f.name]; if (p) x.padrao = p;
      await campo(DE[f.model], S(f.name), f.field_description, f.ttype, x);
    }
    await campo('x_ejc_lancamento', 'x_jovem', 'Jovem', 'many2one', { relation: 'x_ejc_jovem' });
    await campo('x_ejc_lancamento', 'x_tios', 'Tios', 'many2one', { relation: 'x_ejc_tios' });
    if (!(await ck('x_ejc_categoria', 'search_count', [[]]))) for (const c of await ler(ck, 'x_categoria_financeira', [], ['x_name', 'x_studio_tipo', 'x_studio_transferencia', 'x_studio_saldo_inicial', 'x_studio_sequence']))
      if (!/casal/i.test(c.x_name)) await ck('x_ejc_categoria', 'create', [{ x_name: c.x_name, x_tipo: c.x_studio_tipo, x_transferencia: c.x_studio_transferencia, x_saldo_inicial: c.x_studio_saldo_inicial, x_sequence: c.x_studio_sequence }]);

    // ---------- Encontro: palestra, vigília, suplentes, exercício fechado ----------
    const fechado = { ttype: 'boolean' };
    for (const m of ['x_ejc_encontro', 'x_ejc_calendario']) await campo(m, 'x_exercicio_fechado', 'Exercício fechado', fechado.ttype, { depends: 'x_exercicio.x_situacao', compute: "for r in self:\n    r['x_exercicio_fechado'] = r.x_exercicio.x_situacao == 'fechado'" });
    await campo('x_ejc_encontro', 'x_suplentes', 'Suplentes', 'many2many', { relation: 'x_ejc_jovem' });
    await campo('x_ejc_participacao', 'x_palestra', 'Palestra', 'many2one', { relation: 'x_ejc_palestra' });
    await campo('x_ejc_vigilia', 'x_encontro', 'Encontro', 'many2one', { relation: 'x_ejc_encontro', required: true, on_delete: 'cascade' });
    await campo('x_ejc_vigilia', 'x_tipo', 'Tipo', 'selection', { sel: [['jovem', 'Jovem'], ['tios', 'Tios']], padrao: 'jovem' });
    await campo('x_ejc_vigilia', 'x_jovem', 'Jovem', 'many2one', { relation: 'x_ejc_jovem' });
    await campo('x_ejc_vigilia', 'x_tios', 'Tios', 'many2one', { relation: 'x_ejc_tios' });
    await campo('x_ejc_vigilia', 'x_participacao', 'Participação', 'boolean');
    await campo('x_ejc_vigilia', 'x_observacao', 'Observação', 'text');
    await campo('x_ejc_vigilia', 'x_pessoa', 'Quem participa', 'char', { store: true, depends: 'x_tipo,x_jovem,x_jovem.x_name,x_tios,x_tios.x_name', compute: "for r in self:\n    r['x_pessoa'] = (r.x_tios.x_name if r.x_tipo == 'tios' else r.x_jovem.x_name) or ''" });
    await campo('x_ejc_encontro', 'x_vigilias', 'Vigília', 'one2many', { relation: 'x_ejc_vigilia', relation_field: 'x_encontro' });
    if (!(await busca(ck, 'x_ejc_equipe', [['x_name', '=', 'Palestra']], { context: { active_test: false } }))) { await ck('x_ejc_equipe', 'create', [{ x_name: 'Palestra' }]); log.push('equipe Palestra'); }

    // ---------- Ficha cadastral ----------
    const F = 'x_ejc_ficha';
    const ficha = [['x_nome_usual', 'Nome usual', 'char'], ['x_data_nascimento', 'Data de nascimento', 'date'], ['x_telefone', 'Telefone', 'char'], ['x_profissao', 'Profissão', 'char'], ['x_rua', 'Rua', 'char'], ['x_numero', 'Número', 'char'], ['x_bairro', 'Bairro', 'char'], ['x_cep', 'CEP', 'char'], ['x_referencia', 'Referência', 'char'],
      ['x_batizado', 'Batizado', 'boolean'], ['x_eucaristia', 'Primeira eucaristia', 'boolean'], ['x_crismado', 'Crismado', 'boolean'], ['x_pai_nome', 'Nome do pai', 'char'], ['x_pai_telefone', 'Telefone do pai', 'char'], ['x_mae_nome', 'Nome da mãe', 'char'], ['x_mae_telefone', 'Telefone da mãe', 'char'], ['x_pais_ecc', 'Pais fizeram o ECC', 'boolean'],
      ['x_responsavel_nome', 'Responsável', 'char'], ['x_responsavel_telefone', 'Telefone do responsável', 'char'], ['x_autoriza_dados', 'Autoriza uso dos dados', 'boolean'], ['x_autoriza_foto', 'Autoriza uso da foto', 'boolean'], ['x_autorizacao_data', 'Data da autorização', 'date'],
      ['x_encontro_numero', 'Nº do encontro que fez', 'integer'], ['x_foto', 'Foto', 'binary'], ['x_atualizado', 'Cadastro atualizado', 'boolean']];
    for (const [n, d, t] of ficha) await campo(F, n, d, t);
    await campo(F, 'x_comunidade', 'Comunidade', 'many2one', { relation: 'x_comunidade' });
    await campo(F, 'x_encontro', 'Encontro que fez', 'many2one', { relation: 'x_ejc_encontro' });
    await campo(F, 'x_habilidades', 'Habilidades', 'many2many', { relation: 'x_ejc_habilidade' });
    await campo(F, 'x_pastorais', 'Pastorais', 'many2many', { relation: 'x_pastoral' });
    await campo(F, 'x_jovem', 'Jovem', 'many2one', { relation: 'x_ejc_jovem' });
    await campo(F, 'x_menor', 'Menor de 18', 'boolean', { depends: 'x_data_nascimento', compute: "for r in self:\n    n = r.x_data_nascimento\n    h = datetime.date.today()\n    r['x_menor'] = bool(n) and (h.year - n.year - ((h.month, h.day) < (n.month, n.day))) < 18" });
    const atuais = [['x_name', 'Nome', 'char'], ['x_nome_usual', 'Nome usual', 'char'], ['x_data_nascimento', 'Nascimento', 'date'], ['x_telefone', 'Telefone', 'char'], ['x_profissao', 'Profissão', 'char'], ['x_rua', 'Rua', 'char'], ['x_numero', 'Número', 'char'], ['x_bairro', 'Bairro', 'char'], ['x_comunidade', 'Comunidade', 'many2one', 'x_comunidade'], ['x_encontro', 'Encontro que fez', 'many2one', 'x_ejc_encontro']];
    for (const [n, d, t, relation] of atuais) await campo(F, n.replace('x_', 'x_atual_'), '★ ' + d, t, { related: 'x_jovem.' + n, ...(relation ? { relation } : {}) });

    // ---------- Regras ----------
    const grupo = 'for r in records.sudo():\n    if not r.x_company_id:\n        r.write({\'x_company_id\': env.company.id})\n';
    const mesma = (campo2, oQue) => `    if r.${campo2} and r.${campo2}.x_company_id != r.x_company_id:\n        raise UserError("${oQue} é de outro grupo.")\n`;
    const paroquia = '    if r.x_tios and r.x_tios.x_company_id != r.x_company_id.root_id:\n        raise UserError("Os tios escolhidos são de outra paróquia.")\n';
    const exercicio = (d) => `    if not r.x_exercicio and (r.x_encontro.x_exercicio if 'x_encontro' in r._fields and r._name != 'x_ejc_encontro' else False):\n        r.write({'x_exercicio': r.x_encontro.x_exercicio.id})\n    if not r.x_exercicio and r.${d}:\n        ex = env['x_ejc_exercicio'].sudo().search([('x_company_id', '=', r.x_company_id.id), ('x_situacao', '=', 'aberto'), ('x_data_inicio', '<=', r.${d}), ('x_data_fim', '>=', r.${d})], limit=1)\n        if ex:\n            r.write({'x_exercicio': ex.id})\n`;
    await auto('EJC: conferir exercício', 'x_ejc_exercicio', 'on_create_or_write', grupo + '    if r.x_data_inicio and r.x_data_fim and r.x_data_fim < r.x_data_inicio:\n        raise UserError("O fim do exercício é antes do início.")\n');
    await auto('EJC: conferir caixa', 'x_ejc_caixa', 'on_create_or_write', grupo + mesma('x_exercicio', 'O exercício escolhido'));
    await auto('EJC: conferir evento', 'x_ejc_calendario', 'on_create_or_write', grupo + mesma('x_encontro', 'O encontro escolhido') + mesma('x_exercicio', 'O exercício escolhido') + exercicio('x_date') + "    if r.x_date and not r.x_data_fim:\n        r.write({'x_data_fim': r.x_date})\n" + '    if r.x_date and r.x_data_fim and r.x_data_fim < r.x_date:\n        raise UserError("A data final é antes da data do evento.")\n');
    // A visão de mês do Odoo esconde evento sem data final; por isso ela é preenchida. Ao mudar a data de um evento de um dia só, a final acompanha.
    const campoData = await busca(ck, 'ir.model.fields', [['model', '=', 'x_ejc_calendario'], ['name', '=', 'x_date']]);
    await auto('EJC: data final acompanha', 'x_ejc_calendario', 'on_change', "o = record._origin\nif o and record.x_date and o.x_date and o.x_data_fim == o.x_date and record.x_data_fim and (record.x_data_fim == o.x_data_fim or record.x_data_fim < record.x_date):\n    action = {'value': {'x_data_fim': record.x_date}}\n", { on_change_field_ids: [[6, 0, [campoData]]] });
    await auto('EJC: conferir lançamento', 'x_ejc_lancamento', 'on_create_or_write', grupo + "    if not r.x_data:\n        r.write({'x_data': datetime.date.today()})\n" + mesma('x_caixa', 'O caixa escolhido') + mesma('x_evento', 'O evento escolhido') + mesma('x_jovem', 'O jovem escolhido') + paroquia +
      '    ex = r.x_caixa.x_exercicio\n    if ex.x_data_inicio and ex.x_data_fim and not (ex.x_data_inicio <= r.x_data <= ex.x_data_fim):\n        raise UserError("A data %s está fora do período do %s (%s a %s). Escolha um caixa do exercício certo ou corrija a data." % (r.x_data.strftime(\'%d/%m/%Y\'), ex.x_name, ex.x_data_inicio.strftime(\'%d/%m/%Y\'), ex.x_data_fim.strftime(\'%d/%m/%Y\')))\n');
    await auto('EJC: conferir vigília', 'x_ejc_vigilia', 'on_create_or_write', "for r in records.sudo():\n    if not r.x_company_id:\n        r.write({'x_company_id': r.x_encontro.x_company_id.id or env.company.id})\n" + mesma('x_encontro', 'O encontro escolhido') + mesma('x_jovem', 'O jovem escolhido') + paroquia +
      "    if (r.x_tipo == 'tios' and not r.x_tios) or (r.x_tipo != 'tios' and not r.x_jovem):\n        raise UserError(\"Escolha quem participa da vigília.\")\n    nome = 'Vigília - %s' % (r.x_tios.x_name if r.x_tipo == 'tios' else r.x_jovem.x_name)\n    if r.x_name != nome:\n        r.write({'x_name': nome})\n");
    await auto('EJC: exercício do encontro', 'x_ejc_encontro', 'on_create_or_write', grupo + mesma('x_exercicio', 'O exercício escolhido'));
    // A ficha chega pelo formulário com o usuário da API, que fica na filial do ECC: vai para a filial EJC da mesma paróquia.
    await auto('EJC: receber ficha', F, 'on_create_or_write', "for r in records.sudo():\n    if not r.x_company_id:\n        emp = env.company.sudo()\n        if emp.x_movimento != 'ejc':\n            emp = env['res.company'].sudo().search([('parent_id', '=', (emp.parent_id or emp).id), ('x_movimento', '=', 'ejc')], limit=1)\n            if not emp:\n                raise UserError(\"Esta paróquia não tem um grupo do EJC.\")\n        r.write({'x_company_id': emp.id})\n    if r.x_encontro_numero and not r.x_encontro:\n        enc = env['x_ejc_encontro'].sudo().search([('x_company_id', '=', r.x_company_id.id), ('x_ordem', '=', r.x_encontro_numero)])\n        if len(enc) == 1:\n            r.write({'x_encontro': enc.id})\n" + mesma('x_jovem', 'O jovem escolhido') + mesma('x_encontro', 'O encontro escolhido'));
    // Exercício fechado: nada muda
    const TRAVAS = { x_ejc_encontro: ['Este encontro', 'x_exercicio'], x_ejc_participacao: ['Esta participação', 'x_encontro.x_exercicio'], x_ejc_vigilia: ['Este registro de vigília', 'x_encontro.x_exercicio'], x_ejc_calendario: ['Este evento', 'x_exercicio'], x_ejc_caixa: ['Este caixa', 'x_exercicio'], x_ejc_lancamento: ['Este lançamento', 'x_caixa.x_exercicio'] };
    for (const [m, [quem, via]] of Object.entries(TRAVAS)) {
      const code = `if not env.context.get('ejc_ignorar_bloqueio'):\n    raise UserError("${quem} pertence a um exercício fechado. Para criar, alterar ou excluir, o EJC Administrador precisa reabrir o exercício.")\n`;
      const dom = `[('${via}.x_situacao', '=', 'fechado')]`;
      // só campos digitados: renomear um jovem não pode esbarrar na trava
      const tf = (await ler(ck, 'ir.model.fields', [['model', '=', m], ['state', '=', 'manual'], ['compute', '=', false], ['related', '=', false], ['ttype', '!=', 'one2many']], ['name'])).map((f) => f.id);
      await auto(`EJC exercício fechado: ${m} (salvar)`, m, 'on_create_or_write', code, { filter_domain: dom, trigger_field_ids: [[6, 0, tf]] });
      await auto(`EJC exercício fechado: ${m} (registro fechado)`, m, 'on_write', code, { filter_pre_domain: dom, trigger_field_ids: [[6, 0, tf]] });
      await auto(`EJC exercício fechado: ${m} (excluir)`, m, 'on_unlink', code, { filter_domain: dom });
    }
    await auto('EJC exercício fechado: só reabrir', 'x_ejc_exercicio', 'on_write', "for r in records:\n    if r.x_situacao == 'fechado' and not env.context.get('ejc_ignorar_bloqueio'):\n        raise UserError(\"O %s está fechado. Para alterar, reabra o exercício primeiro.\" % r.x_name)\n", { filter_pre_domain: "[('x_situacao', '=', 'fechado')]" });
    await auto('EJC exercício fechado: excluir', 'x_ejc_exercicio', 'on_unlink', 'raise UserError("Um exercício fechado não pode ser excluído.")\n', { filter_domain: "[('x_situacao', '=', 'fechado')]" });

    // ---------- Ações da ficha ----------
    const VAL = "campos = ['x_name', 'x_nome_usual', 'x_data_nascimento', 'x_telefone', 'x_profissao', 'x_rua', 'x_numero', 'x_bairro', 'x_cep', 'x_referencia', 'x_latitude', 'x_longitude', 'x_batizado', 'x_eucaristia', 'x_crismado', 'x_pai_nome', 'x_pai_telefone', 'x_mae_nome', 'x_mae_telefone', 'x_responsavel_nome', 'x_responsavel_telefone', 'x_foto', 'x_cor']\n# Só o que veio preenchido: campo vazio na ficha não apaga o cadastro.\nvals = {c: record[c] for c in campos if record[c]}\nif record.x_comunidade:\n    vals['x_comunidade'] = record.x_comunidade.id\nif record.x_encontro:\n    vals['x_encontro'] = record.x_encontro.id\nif record.x_habilidades:\n    vals['x_habilidades'] = [(6, 0, record.x_habilidades.ids)]\nif record.x_pastorais:\n    vals['x_pastorais'] = [(6, 0, record.x_pastorais.ids)]\nif record.x_autorizacao_data:\n    vals.update({'x_autoriza_dados': record.x_autoriza_dados, 'x_autoriza_foto': record.x_autoriza_foto, 'x_autorizacao_data': record.x_autorizacao_data})\n";
    const AVISO = (t) => `action = {'type': 'ir.actions.client', 'tag': 'display_notification', 'params': {'title': ${t}, 'type': 'success', 'sticky': False, 'next': {'type': 'ir.actions.client', 'tag': 'soft_reload'}}}\n`;
    const aLoc = await acao('EJC: localizar jovem da ficha', F, `J = env['x_ejc_jovem'].with_context(active_test=False)
base = [('x_company_id', '=', record.x_company_id.id)]
achado = J.browse()
dig = ''.join([c for c in (record.x_telefone or '') if c.isdigit()])[-8:]
if record.x_name:
    achado = J.search(base + [('x_name', '=ilike', record.x_name.strip())])
if len(achado) != 1 and len(dig) == 8:
    achado = J.search(base + [('x_telefone', '!=', False)]).filtered(lambda j: ''.join([c for c in j.x_telefone if c.isdigit()])[-8:] == dig)
if len(achado) != 1 and record.x_data_nascimento and record.x_name:
    achado = J.search(base + [('x_data_nascimento', '=', record.x_data_nascimento), ('x_name', '=ilike', record.x_name.split()[0] + ' %')])
if len(achado) == 1:
    record.write({'x_jovem': achado.id})
    ${AVISO("'Encontrado: %s. Confira antes de aplicar.' % achado.x_name")}else:
    action = {'type': 'ir.actions.client', 'tag': 'display_notification', 'params': {'title': 'Nenhum jovem encontrado com segurança. Escolha no campo Jovem ou crie um novo.', 'type': 'warning', 'sticky': False}}
`);
    const aApl = await acao('EJC: aplicar ficha no jovem', F, `if not record.x_jovem:\n    raise UserError("Escolha o jovem antes de aplicar.")\n${VAL}record.x_jovem.write(vals)\nrecord.write({'x_atualizado': True})\n${AVISO("'%s atualizado com os dados da ficha.' % record.x_jovem.x_name")}`);
    const aCri = await acao('EJC: criar jovem da ficha', F, `if record.x_jovem:\n    raise UserError("Esta ficha já está ligada a um jovem. Use Aplicar no jovem.")\n${VAL}vals.update({'x_company_id': record.x_company_id.id, 'x_status': 'caminhada'})\nj = env['x_ejc_jovem'].create(vals)\nrecord.write({'x_jovem': j.id, 'x_atualizado': True})\n${AVISO("'Jovem %s criado.' % j.x_name")}`);

    // ---------- Relatórios ----------
    const qweb = async (nome, arch) => {
      const key = 'studio_customization.' + nome, id = await busca(ck, 'ir.ui.view', [['key', '=', key]]);
      if (id) await ck('ir.ui.view', 'write', [[id], { arch_base: arch }]); else await ck('ir.ui.view', 'create', [{ name: key, key, type: 'qweb', arch_base: arch }]);
      return key;
    };
    const rel = async (name, model, report_name, papel, nomeArq) => {
      const id = await busca(ck, 'ir.actions.report', [['report_name', '=', report_name]]);
      if (id) return id;
      log.push('relatório ' + name);
      return um(await ck('ir.actions.report', 'create', [{ name, model, report_name, report_type: 'qweb-pdf', paperformat_id: papel, binding_model_id: MOD[model], print_report_name: nomeArq }]));
    };
    const papel = await busca(ck, 'report.paperformat', [['name', '=', 'A4 - Report Encontro']]), papelCal = await busca(ck, 'report.paperformat', [['name', 'like', 'Calendário ECC']]);
    const orig = Object.fromEntries((await ler(ck, 'ir.ui.view', [['key', 'in', ['studio_customization.prestacao_contas_ecc', 'studio_customization.calendario_ano_ecc']]], ['key', 'arch_db'])).map((v) => [v.key.split('.')[1], v.arch_db]));
    const kPre = await qweb('ejc_prestacao_contas', S(orig.prestacao_contas_ecc).replace(/prestacao_contas_ecc/g, 'ejc_prestacao_contas').replace(/>ECC — /g, '>EJC — ').replace('sistema ECC', 'sistema EJC'));
    const kCal = await qweb('ejc_calendario_ano', S(orig.calendario_ano_ecc).replace(/calendario_ano_ecc/g, 'ejc_calendario_ano').replace(/>ECC — /g, '>EJC — ').replace(/'Grupão'/g, "'Reunião'").replace(/'grupao'/g, "'reuniao'")
      .replace("'outro': '#888888'", "'retiro': '#0E7C86', 'outro': '#888888'").replace("'outro': '#F7F7F7'", "'retiro': '#EFF9FA', 'outro': '#F7F7F7'").replace("'Missa': 'missa'", "'Retiro': 'retiro', 'Missa': 'missa'").replace("('missa', 'Missa')", "('missa', 'Missa'), ('retiro', 'Retiro')"));
    const th = (t, w) => `<th style="text-align: left; padding: 5px 8px; border: 0 !important; border-bottom: 1px solid #ddd !important; color: #555; font-size: 11px; text-transform: uppercase; width: ${w}%;">${t}</th>`;
    const td = (c) => `<td style="padding: 5px 8px; border: 0 !important; border-bottom: 1px solid #eee !important; overflow-wrap: break-word;">${c}</td>`;
    const info = (r, v) => `<td style="border: 0 !important; padding: 6px 12px 6px 0; width: 33%; vertical-align: top;"><span style="color: #888; display: block; font-size: 12px;">${r}</span><strong>${v}</strong></td>`;
    const h4 = (t) => `<h4 t-attf-style="color: {{_cor}}; border-bottom: 1px solid #D0D5DB; padding-bottom: 4px; margin: 14px 0 10px 0; font-size: 13px; text-transform: uppercase; letter-spacing: 0.06em;">${t}</h4>`;
    await qweb('ejc_rel_cabecalho', `<t t-name="studio_customization.ejc_rel_cabecalho"><table t-attf-style="width: 100%; border: 0 !important; border-collapse: collapse; border-bottom: 2px solid {{_cor}} !important; margin-bottom: 14px;"><tbody style="border: 0 !important;"><tr style="border: 0 !important;"><td t-if="_emp.logo" style="border: 0 !important; width: 1%; white-space: nowrap; vertical-align: middle; padding: 0 16px 12px 0;"><img t-att-src="image_data_uri(_emp.logo)" style="height: 100px; width: auto; max-width: 180px; display: block;"/></td><td style="border: 0 !important; vertical-align: middle; padding: 0 0 12px 0;"><h2 style="color: #1F2933; margin: 0 0 4px 0; font-size: 24px;"><t t-esc="encontro.x_name"/></h2><span style="font-size: 14px; color: #666;">EJC — <t t-esc="(_emp.report_header and _emp.report_header.striptags()) or _emp.name"/></span></td></tr></tbody></table>${h4('Informações gerais')}<table style="width: 100%; border: 0 !important; font-size: 14px;"><tbody style="border: 0 !important;"><tr style="border: 0 !important;">${info('Data', '<t t-if="encontro.x_data"><t t-esc="encontro.x_data" t-options="{\'widget\': \'date\'}"/></t><t t-else="">—</t>')}${info('Local', '<t t-esc="encontro.x_local or \'—\'"/>')}${info('Diretor espiritual', '<t t-esc="encontro.x_diretor_espiritual or \'—\'"/>')}</tr></tbody></table><div style="font-size: 14px; padding: 4px 0 6px 0;"><span style="color: #888; display: block; font-size: 12px;">Tema</span><strong><t t-esc="encontro.x_tema or '—'"/></strong></div></t>`);
    await qweb('ejc_rel_tabela', `<t t-name="studio_customization.ejc_rel_tabela"><t t-set="_pal" t-value="any(p.x_palestra for p in linhas)"/><table style="width: 100%; border: 0 !important; border-collapse: collapse; font-size: 13px; table-layout: fixed;"><thead style="border: 0 !important;"><tr style="border: 0 !important; background: #fafafa;">${th('Encontrista', 23)}${th('Telefone', 16)}${th('Papel', 12)}<t t-if="_pal">${th('Palestra', 17)}</t>${th('Complemento', 14)}${th('Encontro', 12)}${th('Endereço', 23)}</tr></thead><tbody style="border: 0 !important;"><tr t-foreach="linhas" t-as="p" t-attf-style="border: 0 !important; {{'font-weight: 600;' if p.x_papel == 'coordenador' else ''}}">${td('<t t-esc="p.x_pessoa"/><t t-if="p.x_tipo == \'tios\'"> (tios)</t>')}${td('<t t-esc="p.x_telefones or \'—\'"/>')}${td('<t t-esc="\'Coordenador\' if p.x_papel == \'coordenador\' else \'Membro\'"/>')}<t t-if="_pal">${td('<t t-esc="p.x_palestra.x_name or \'—\'"/>')}</t>${td('<t t-esc="p.x_observacao or \'—\'"/>')}${td('<t t-esc="p.x_encontro_fez or \'—\'"/>')}${td('<t t-esc="\', \'.join([t for t in [p.x_jovem.x_rua, p.x_jovem.x_numero, p.x_jovem.x_bairro] if t]) or \'—\'"/>')}</tr></tbody></table></t>`);
    const abre = (nome) => `<t t-name="studio_customization.${nome}"><t t-call="web.html_container"><t t-foreach="docs" t-as="encontro"><t t-call="web.basic_layout"><t t-set="_emp" t-value="encontro.x_company_id or res_company"/><t t-set="_cor" t-value="_emp.primary_color or '#3D4B5C'"/><t t-set="_cor2" t-value="_emp.secondary_color or '#F1F3F5'"/><t t-set="aceitos" t-value="encontro.x_participacoes.filtered(lambda p: p.x_situacao == 'aceito' and p.x_equipe).sorted(lambda p: (p.x_papel != 'coordenador', p.x_sequence, p.x_pessoa or ''))"/><t t-set="equipes" t-value="aceitos.mapped('x_equipe').sorted(lambda e: (e.x_name != 'Coordenador Geral', e.x_name))"/><div class="page" style="font-size: 13px; color: #333;">`;
    const fecha = '</div></t></t></t></t>';
    const faixa = '<div t-attf-style="background: {{_cor2}}; border-left: 3px solid {{_cor}}; padding: 4px 10px; font-size: 14px; font-weight: 700; color: #1F2933; margin-bottom: 6px;"><t t-esc="equipe.x_name"/></div>';
    const vazio = '<p t-if="not equipes" style="color: #777;">Nenhuma participação aceita neste encontro.</p>';
    const kCom = await qweb('ejc_relatorio_completo', `${abre('ejc_relatorio_completo')}<t t-call="studio_customization.ejc_rel_cabecalho"/>${h4('Equipes')}${vazio}<div t-foreach="equipes" t-as="equipe" style="margin-bottom: 16px; page-break-inside: avoid;">${faixa}<t t-set="linhas" t-value="aceitos.filtered(lambda p: p.x_equipe == equipe)"/><t t-call="studio_customization.ejc_rel_tabela"/></div><div t-if="equipes" style="page-break-inside: avoid;">${h4('Quantidade por equipe')}<t t-set="_ids" t-value="[p.x_equipe.id for p in aceitos]"/><t t-set="_max" t-value="max([_ids.count(i) for i in _ids])"/><p>Total de participações: <strong><t t-esc="len(aceitos)"/></strong></p><table style="width: 100%; border: 0 !important; font-size: 13px;"><tbody style="border: 0 !important;"><tr t-foreach="equipes" t-as="e" style="border: 0 !important;"><t t-set="_n" t-value="_ids.count(e.id)"/><td style="border: 0 !important; width: 26%; padding: 3px 8px 3px 0;"><t t-esc="e.x_name"/></td><td style="border: 0 !important; padding: 3px 0;"><div t-attf-style="background: {{_cor}}; height: 12px; width: {{int(_n * 100 / _max)}}%;"/></td><td style="border: 0 !important; width: 8%; text-align: right; font-weight: 700;"><t t-esc="_n"/></td></tr></tbody></table></div>${fecha}`);
    const kEqu = await qweb('ejc_relatorio_equipes', `${abre('ejc_relatorio_equipes')}<t t-call="studio_customization.ejc_rel_cabecalho"/>${h4('Coordenadores por equipe')}${vazio}<t t-foreach="equipes" t-as="equipe"><t t-set="linhas" t-value="aceitos.filtered(lambda p: p.x_equipe == equipe and p.x_papel == 'coordenador')"/><div t-if="linhas" style="margin-bottom: 14px; page-break-inside: avoid;">${faixa}<t t-call="studio_customization.ejc_rel_tabela"/></div></t><div t-foreach="equipes" t-as="equipe" style="page-break-before: always;"><t t-call="studio_customization.ejc_rel_cabecalho"/>${h4('Equipe: <t t-esc="equipe.x_name"/>')}<t t-set="linhas" t-value="aceitos.filtered(lambda p: p.x_equipe == equipe)"/><t t-call="studio_customization.ejc_rel_tabela"/></div>${fecha}`);
    const rCom = await rel('Relatório Completo', 'x_ejc_encontro', kCom, papel, "'Relatório EJC - %s' % object.x_name");
    const rEqu = await rel('Equipes Serviços', 'x_ejc_encontro', kEqu, papel, "'Equipes EJC - %s' % object.x_name");
    const rPre = await rel('Prestação de contas', 'x_ejc_exercicio', kPre, papel, "'Prestação de contas EJC - %s' % object.x_name");
    const rCal = await rel('Calendário do ano', 'x_ejc_exercicio', kCal, papelCal, "'Calendário EJC - %s' % object.x_name");

    // ---------- Telas do financeiro, copiadas do ECC ----------
    const vs = await ler(ck, 'ir.ui.view', [['model', 'in', FIN], ['mode', '=', 'primary'], ['type', '!=', 'qweb']], ['name', 'model', 'type', 'arch_db', 'priority']);
    const ids = {};
    const primeiro = (a, n, x) => a.replace(`<field name="${n}"`, `<field name="${n}" ${x}`);
    for (const v of vs) {
      let a = S(v.arch_db);
      a = a.replace(/<field name="x_casal"[^>]*\/>/g, (m) => (/domain|options/.test(m) ? '<field name="x_jovem" options="{\'no_create\': True}"/><field name="x_tios" options="{\'no_create\': True}"/>' : m.replace('x_casal', 'x_jovem') + m.replace('x_casal', 'x_tios')));
      if (v.model === 'x_exercicio_financeiro' && v.type === 'form') {
        a = a.replace('name="319"', `name="${rPre}"`).replace('name="371"', `name="${rCal}"`).replace(/<page string="Grupões"[\s\S]*?<\/page>/, '').replace(/<field name="x_tipo_encontro"\/>/, '');
        a = a.replace(/(<page string="Encontro"[\s\S]*?)<field name="x_date"\/>/, '$1<field name="x_data"/>');
        for (const n of ['x_name', 'x_ano', 'x_data_inicio', 'x_data_fim', 'x_caixa_ids']) a = primeiro(a, n, 'readonly="x_situacao == \'fechado\'"');
        a = a.replace(/(<page string="Observações"[\s\S]*?<field name="x_observacao")/, '$1 readonly="x_situacao == \'fechado\'"');
        a = a.replace('<sheet>', '<div class="alert alert-secondary mb-0 text-center" role="status" invisible="x_situacao != \'fechado\'">Exercício fechado: disponível somente para consulta.</div><sheet>').replace('name="x_company_id"', 'name="x_company_id"');
      }
      ids[v.model + v.type + (v.priority > 20 ? '2' : '')] = await tela(DE[v.model], v.type, a, v.priority > 20 ? '.evento' : '', v.priority);
    }

    // ---------- Telas próprias ----------
    const nc = 'options="{\'no_create\': True}"', tel = 'widget="phone" options="{\'enable_sms\': false}"', RO = 'readonly="x_exercicio_fechado"';
    const fita = '<widget name="web_ribbon" title="Arquivado" bg_color="text-bg-danger" invisible="x_active"/><field name="x_active" invisible="1"/>';
    const grupoF = `<field name="x_company_id" groups="base.group_multi_company" ${nc}/>`;
    const C = 'x_ejc_calendario';
    await tela(C, 'form', `<form string="Evento"><field name="x_exercicio_fechado" invisible="1"/><div class="alert alert-secondary mb-0 text-center" role="status" invisible="not x_exercicio_fechado">Este evento pertence a um exercício fechado e está disponível somente para consulta.</div><sheet>${fita}<div class="oe_title"><h1><field name="x_name" required="1" placeholder="Evento…" ${RO}/></h1></div><group><group><field name="x_date" required="1" ${RO}/><field name="x_data_fim" ${RO}/><field name="x_tipo_de_evento" ${RO}/><field name="x_encontro" ${nc} ${RO}/><field name="x_exercicio" ${nc} ${RO} placeholder="Preenchido pela data"/>${grupoF}</group></group></sheet><chatter/></form>`);
    await tela(C, 'list', '<list string="Calendário" default_order="x_date asc" multi_edit="1"><field name="x_name"/><field name="x_date" optional="show"/><field name="x_data_fim" optional="show"/><field name="x_tipo_de_evento" optional="show"/><field name="x_encontro" optional="show"/><field name="x_exercicio" optional="hide"/></list>');
    await tela(C, 'calendar', '<calendar string="Calendário" date_start="x_date" date_stop="x_data_fim" color="x_tipo_de_evento" mode="month" event_open_popup="true"><field name="x_tipo_de_evento"/><field name="x_encontro"/></calendar>');
    await tela(C, 'kanban', '<kanban class="o_kanban_mobile" default_order="x_date"><templates><t t-name="card"><div class="d-flex justify-content-between align-items-start gap-2"><strong class="fs-6 text-truncate"><field name="x_name"/></strong><field name="x_tipo_de_evento" widget="badge"/></div><div class="small"><i class="fa fa-calendar me-1 text-muted" title="Data"/><field name="x_date"/><t t-if="record.x_data_fim.raw_value"> a <field name="x_data_fim"/></t></div></t></templates></kanban>');
    await tela(C, 'search', `<search><field name="x_name"/><field name="x_encontro"/><field name="x_exercicio"/><separator/>${['Missa', 'Encontro', 'Reunião', 'Retiro', 'Evento', 'Arraial', 'Paróquia'].map((t, i) => `<filter string="${t}" name="t${i}" domain="[('x_tipo_de_evento', '=', '${t}')]"/>`).join('')}<separator/><filter date="x_date" name="data" string="Data"/><separator/><filter name="exercicio_aberto" string="Exercício aberto" domain="['|', ('x_exercicio', '=', False), ('x_exercicio.x_situacao', '=', 'aberto')]"/><separator/><filter string="Arquivado" name="arquivados" domain="[('x_active', '=', False)]"/><filter name="g_ex" string="Exercício" context="{'group_by': 'x_exercicio'}"/><filter name="g_enc" string="Encontro" context="{'group_by': 'x_encontro'}"/></search>`);
    await tela('x_ejc_palestra', 'list', '<list string="Palestras" editable="bottom"><field name="x_sequence" widget="handle"/><field name="x_name" required="1"/></list>');
    const quem = `<field name="x_tipo" widget="radio" options="{'horizontal': true}" required="1"/><field name="x_jovem" ${nc} invisible="x_tipo != 'jovem'" required="x_tipo == 'jovem'"/><field name="x_tios" ${nc} invisible="x_tipo != 'tios'" required="x_tipo == 'tios'"/><field name="x_participacao" widget="boolean_toggle"/><field name="x_observacao"/>`;
    await tela('x_ejc_vigilia', 'form', `<form string="Vigília"><sheet><group><field name="x_encontro" ${nc}/>${quem}</group></sheet></form>`);
    await tela('x_ejc_vigilia', 'list', '<list string="Vigília"><field name="x_sequence" widget="handle"/><field name="x_encontro" optional="show"/><field name="x_pessoa"/><field name="x_tipo" optional="show"/><field name="x_participacao" optional="show"/><field name="x_observacao" optional="show"/></list>');
    const par = (n, r, w = '') => `<field name="${n}" ${w}/>`, atual = (n) => `<field name="${n.replace('x_', 'x_atual_')}" readonly="1"/>`;
    await tela(F, 'form', `<form string="Ficha Cadastral" create="0" duplicate="0"><header><button name="${aLoc}" type="action" string="Localizar jovem" class="btn-primary" invisible="x_jovem or x_atualizado"/><button name="${aApl}" type="action" string="Aplicar no jovem" class="btn-primary" invisible="not x_jovem or x_atualizado" confirm="Os dados preenchidos na ficha vão substituir os do cadastro. Continuar?"/><button name="${aCri}" type="action" string="Criar jovem" class="btn-secondary" invisible="x_jovem or x_atualizado" confirm="Criar um cadastro novo com os dados desta ficha?"/></header><sheet>${fita}<widget name="web_ribbon" title="Atualizado" bg_color="text-bg-success" invisible="not x_atualizado or not x_active"/><field name="x_atualizado" invisible="1"/><field name="x_menor" invisible="1"/><div class="oe_title"><h1><field name="x_name" required="1" placeholder="Nome completo"/></h1></div><group>${grupoF}<field name="x_jovem" ${nc} readonly="x_atualizado" placeholder="Cadastro que será atualizado"/></group><group><group string="Ficha enviada"><field name="x_nome_usual"/><field name="x_data_nascimento"/><field name="x_telefone" ${tel}/><field name="x_profissao"/><field name="x_rua"/><field name="x_numero"/><field name="x_bairro"/><field name="x_comunidade" ${nc}/><field name="x_encontro" ${nc}/><field name="x_encontro_numero" string="Nº informado" invisible="not x_encontro_numero"/><field name="x_cor"/></group><group string="Cadastro atual" invisible="not x_jovem">${atuais.map(([n]) => atual(n)).join('')}${atual('x_cor')}</group></group><group><group string="Outros dados"><field name="x_cep"/><field name="x_referencia"/><field name="x_batizado" widget="boolean_toggle"/><field name="x_eucaristia" widget="boolean_toggle"/><field name="x_crismado" widget="boolean_toggle"/><field name="x_habilidades" widget="many2many_tags" ${nc}/><field name="x_pastorais" widget="many2many_tags" options="{'no_create': True}" domain="[('x_studio_company_id', '=', x_company_id)]"/></group><group string="Pais"><field name="x_pai_nome"/><field name="x_pai_telefone" ${tel}/><field name="x_mae_nome"/><field name="x_mae_telefone" ${tel}/><field name="x_pais_ecc" widget="boolean_toggle"/></group></group><group string="Responsável" invisible="not x_menor and not x_responsavel_nome"><group><field name="x_responsavel_nome"/><field name="x_responsavel_telefone" ${tel}/></group><group><field name="x_autoriza_dados" widget="boolean_toggle"/><field name="x_autoriza_foto" widget="boolean_toggle"/><field name="x_autorizacao_data"/></group></group><group string="Foto"><field name="x_foto" nolabel="1" widget="image" options="{'size': [0, 220]}"/></group></sheet><chatter/></form>`);
    await tela(F, 'list', `<list string="Fichas Cadastrais" create="0" duplicate="0" default_order="create_date desc" decoration-muted="x_atualizado"><field name="create_date" string="Enviada em"/><field name="x_name"/><field name="x_telefone" ${tel} optional="show"/><field name="x_encontro" optional="show"/><field name="x_comunidade" optional="show"/><field name="x_jovem" optional="show"/><field name="x_atualizado" string="Atualizado" optional="show"/></list>`);
    await tela(F, 'kanban', `<kanban create="0" class="o_kanban_mobile" default_order="create_date desc"><templates><t t-name="card"><strong class="fs-6 text-truncate"><field name="x_name"/></strong><div class="small"><i class="fa fa-phone me-1 text-muted" title="Telefone"/><field name="x_telefone" ${tel}/></div><div class="small text-muted"><field name="create_date"/></div></t></templates></kanban>`);
    await tela(F, 'search', '<search><field name="x_name"/><field name="x_telefone"/><filter string="A atualizar" name="pendentes" domain="[(\'x_atualizado\', \'=\', False)]"/><filter string="Atualizadas" name="feitas" domain="[(\'x_atualizado\', \'=\', True)]"/><separator/><filter string="Arquivado" name="arquivados" domain="[(\'x_active\', \'=\', False)]"/></search>');

    // ---------- Ações de janela ----------
    const janela = async (name, res_model, view_mode, x = {}) => {
      const id = await busca(ck, 'ir.actions.act_window', [['name', '=', name], ['res_model', '=', res_model]]);
      const v = { name, res_model, view_mode, ...x };
      if (id) { delete v.view_ids; await ck('ir.actions.act_window', 'write', [[id], v]); return id; }
      return um(await ck('ir.actions.act_window', 'create', [v]));
    };
    const pal = await busca(ck, 'x_ejc_equipe', [['x_name', '=', 'Palestra']]);
    const ajuda = (t) => ({ help: `<p class="o_view_nocontent_smiling_face">${t}</p>` });
    window.ACOES_EJC = {
      ficha: await janela('Fichas Cadastrais', F, 'list,kanban,form', { context: "{'search_default_pendentes': 1}", ...ajuda('Nenhuma ficha a atualizar') }),
      calendario: await janela('Calendário', C, 'list,kanban,form,calendar', { context: "{'search_default_exercicio_aberto': 1}", ...ajuda('Nenhum evento cadastrado') }),
      exercicio: await janela('Exercícios', 'x_ejc_exercicio', 'list,kanban,form', ajuda('Crie o exercício do ano, com início e fim')),
      palestrantes: await janela('Palestrantes', 'x_ejc_participacao', 'list,kanban,form', { domain: `[('x_equipe', '=', ${pal})]`, context: `{'default_x_equipe': ${pal}, 'search_default_aceito': 1}`, ...ajuda('Nenhum palestrante cadastrado') }),
      palestra: await janela('Palestras', 'x_ejc_palestra', 'list', ajuda('Cadastre os temas das palestras do EJC')),
      lancamento: await janela('Lançamentos', 'x_ejc_lancamento', 'list,kanban,form,pivot,graph', { context: "{'search_default_exercicio_aberto': 1, 'search_default_g_mes': 1}", ...ajuda('Nenhum lançamento encontrado') }),
      analise: await janela('Análise financeira', 'x_ejc_lancamento', 'graph,pivot,list,form', { context: "{'search_default_exercicio_aberto': 1}" }),
      resultado: await janela('Resultado por evento', 'x_ejc_lancamento', 'pivot,list,form', { domain: "[('x_evento', '!=', False)]", context: "{'search_default_exercicio_aberto': 1}", view_ids: [[0, 0, { sequence: 1, view_mode: 'pivot', view_id: ids.x_lancamento_financeiropivot2 }], [0, 0, { sequence: 2, view_mode: 'list' }], [0, 0, { sequence: 3, view_mode: 'form' }]] }),
      caixa: await janela('Caixas', 'x_ejc_caixa', 'list,kanban', { context: "{'group_by': 'x_exercicio'}", ...ajuda('Nenhum caixa cadastrado') }),
      categoria: await janela('Categorias financeiras', 'x_ejc_categoria', 'list,kanban'),
      relatorio: rCom, equipes: rEqu
    };
    return log;
  };

  window.menusEJC = async (ck) => {
    const A = window.ACOES_EJC, menus = await ler(ck, 'ir.ui.menu', [['id', 'child_of', 201]], ['name', 'action', 'parent_id'], { context: { 'ir.ui.menu.full_list': true } });
    const grupo = async (name, sequence) => { const m = menus.find((x) => x.name === name && !x.action && x.parent_id && x.parent_id[0] === 201); if (m) { await ck('ir.ui.menu', 'write', [[m.id], { sequence }]); return m.id; } return um(await ck('ir.ui.menu', 'create', [{ name, sequence, parent_id: 201 }])); };
    const gJ = await grupo('Jovens', 1), gE = await grupo('Encontro', 3), gF = await grupo('Financeiro', 5), gC = await grupo('Cadastro', 10);
    const item = async (acao, name, parent_id, sequence, group_ids) => {
      const action = 'ir.actions.act_window,' + acao, m = menus.find((x) => x.action === action && x.parent_id[0] === parent_id), v = { name, parent_id, sequence, action, ...(group_ids ? { group_ids: [[6, 0, group_ids]] } : {}) };
      if (m) await ck('ir.ui.menu', 'write', [[m.id], v]); else await ck('ir.ui.menu', 'create', [v]);
    };
    await item(A.ficha, 'Fichas Cadastrais', gJ, 2);
    await item(A.exercicio, 'Exercícios', gE, 0); await item(A.palestrantes, 'Palestrantes', gE, 3); await item(A.calendario, 'Calendário', gE, 4);
    await item(A.lancamento, 'Lançamentos', gF, 1); await item(A.exercicio, 'Exercícios', gF, 2); await item(A.analise, 'Análise', gF, 3); await item(A.resultado, 'Resultado por evento', gF, 4); /* sem menu Caixas: ficam na tela do Exercício (Ewerton, 23/12/2026) */ await item(A.categoria, 'Categorias', gF, 6);
    await item(A.palestra, 'Palestras', gC, 2, [27, 4]);
    return (await ck('ir.ui.menu', 'search_count', [[['id', 'child_of', 201]]]));
  };
})();
