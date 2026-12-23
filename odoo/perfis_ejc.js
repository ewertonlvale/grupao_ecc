// Perfis do EJC no molde do ECC: Consulta, Pós (antes Edição), Montagem, Finanças e Administrador.
// Decisão do Ewerton (23/12/2026): Consulta vê tudo; só o Administrador reabre exercício fechado.
// Ordem: por último, depois de modulosEJC, telasEJC e menusEJC. Pode ser repetido.
window.perfisEJC = async (ck) => {
  const log = [], um = (x) => (Array.isArray(x) ? x[0] : x), all = { context: { active_test: false } };
  const busca = async (m, d) => um(await ck(m, 'search', [d], all));
  const CONSULTA = 25, POS = 26, ADMIN = 27, SISTEMA = 4;

  // ---------- grupos ----------
  const [{ privilege_id }] = await ck('res.groups', 'read', [[CONSULTA], ['privilege_id']]);
  const [priv] = await ck('res.groups.privilege', 'read', [[privilege_id[0]], ['name', 'category_id']]);
  const grupo = async (xml, name, comment) => {
    let id = (await ck('ir.model.data', 'search_read', [[['module', '=', 'studio_customization'], ['name', '=', xml]]], { fields: ['res_id'] }))[0]?.res_id;
    if (!id) {
      const p = um(await ck('res.groups.privilege', 'create', [{ name: priv.name, category_id: priv.category_id && priv.category_id[0] }]));
      id = um(await ck('res.groups', 'create', [{ name, privilege_id: p, implied_ids: [[6, 0, [CONSULTA]]] }]));
      await ck('ir.model.data', 'create', [{ module: 'studio_customization', name: xml, model: 'res.groups', res_id: id, noupdate: true }]);
      log.push(`grupo ${name} ${id}`);
    }
    await ck('res.groups', 'write', [[id], { name, comment }]);
    return id;
  };
  for (const [id, xml] of [[POS, 'grupo_ejc_pos'], [ADMIN, 'grupo_ejc_admin']])
    if (!(await busca('ir.model.data', [['module', '=', 'studio_customization'], ['name', '=', xml]]))) await ck('ir.model.data', 'create', [{ module: 'studio_customization', name: xml, model: 'res.groups', res_id: id, noupdate: true }]);
  const MONT = await grupo('grupo_ejc_montagem', 'Montagem', 'Consulta + encontros, equipes de trabalho, vigília e palestras do EJC.');
  const FIN = await grupo('grupo_ejc_financas', 'Finanças', 'Consulta + caixas, lançamentos, categorias e exercícios do EJC. Não reabre exercício fechado.');
  await ck('res.groups', 'write', [[CONSULTA], { comment: 'Vê todos os dados do EJC da sua paróquia, inclusive o financeiro, sem alterar.' }]);
  await ck('res.groups', 'write', [[POS], { name: 'Pós', comment: 'Consulta + jovens, fichas cadastrais, círculos, calendário e pastorais do EJC.' }]);
  await ck('res.groups', 'write', [[ADMIN], { comment: 'Todos os perfis do EJC, mais usuários, habilidades, exclusões e reabertura de exercício fechado.', implied_ids: [[6, 0, [CONSULTA, POS, MONT, FIN]]] }]);

  // ---------- permissões: [ler, alterar, criar, excluir] ----------
  const acesso = async (model, g, p, nome) => {
    const model_id = await busca('ir.model', [['model', '=', model]]), id = await busca('ir.model.access', [['model_id', '=', model_id], ['group_id', '=', g]]);
    if (!p) { if (id) { await ck('ir.model.access', 'unlink', [[id]]); log.push(`${nome}: sem alterar ${model}`); } return; }
    const v = { perm_read: true, perm_write: !!p[0], perm_create: !!p[1], perm_unlink: !!p[2] };
    if (id) await ck('ir.model.access', 'write', [[id], v]);
    else await ck('ir.model.access', 'create', [{ name: `ejc_${nome}_${model}`, model_id, group_id: g, ...v }]);
  };
  const LAC = [1, 1, 0], TUDO = [1, 1, 1];
  for (const [m, p] of [['x_ejc_jovem', LAC], ['x_ejc_ficha', LAC], ['x_ejc_circulo', LAC], ['x_pastoral', LAC], ['x_ejc_calendario', TUDO], ['x_ejc_encontro', null], ['x_ejc_participacao', null], ['x_ejc_vigilia', null]]) await acesso(m, POS, p, 'pos');
  for (const [m, p] of [['x_ejc_encontro', LAC], ['x_ejc_participacao', TUDO], ['x_ejc_vigilia', TUDO], ['x_ejc_palestra', LAC]]) await acesso(m, MONT, p, 'montagem');
  for (const m of ['x_ejc_exercicio', 'x_ejc_categoria', 'x_ejc_caixa', 'x_ejc_lancamento']) await acesso(m, FIN, TUDO, 'financas');

  // ---------- menu Palestras também para a Montagem ----------
  const menuPalestra = await busca('ir.ui.menu', [['name', '=', 'Palestras'], ['group_ids', 'in', [ADMIN]]]);
  if (menuPalestra) await ck('ir.ui.menu', 'write', [[menuPalestra], { group_ids: [[4, MONT]] }]);

  // ---------- reabrir exercício: só o Administrador ----------
  const [trava] = await ck('base.automation', 'search_read', [[['name', '=', 'EJC exercício fechado: só reabrir']]], { fields: ['action_server_ids'] });
  await ck('ir.actions.server', 'write', [trava.action_server_ids, { code: `if not env.context.get('ejc_ignorar_bloqueio'):
    for r in records:
        if r.x_situacao == 'fechado':
            raise UserError("O %s está fechado. Para alterar, reabra o exercício primeiro." % r.x_name)
        if not (env.user.has_group('studio_customization.grupo_ejc_admin') or env.user.has_group('base.group_system')):
            raise UserError("Só o EJC Administrador pode reabrir um exercício fechado.")
` }]);

  // ---------- cadastro de usuários ----------
  const TODOS = [CONSULTA, POS, MONT, FIN, ADMIN];
  for (const s of await ck('ir.actions.server', 'search_read', [[['model_name', '=', 'x_usuario_paroquia'], ['code', 'ilike', 'PERFIS_EJC']]], { fields: ['code'] }))
    await ck('ir.actions.server', 'write', [[s.id], { code: s.code.replace(/PERFIS_EJC = \[[^\]]*\]/, `PERFIS_EJC = [${TODOS.join(', ')}]`) }]);
  const perfis = await busca('ir.model.fields', [['model', '=', 'x_usuario_paroquia'], ['name', '=', 'x_studio_perfis']]);
  await ck('ir.model.fields', 'write', [[perfis], { domain: `[('id', 'in', [19, 20, 21, 22, 23, 24, ${TODOS.join(', ')}])]` }]);
  const [tu] = await ck('ir.ui.view', 'search_read', [[['name', '=', 'ejc.x_usuario_paroquia.form']]], { fields: ['arch_db'] });
  await ck('ir.ui.view', 'write', [[tu.id], { arch_base: tu.arch_db.replace(/domain="\[\('id', 'in', \[[^\]]*\]\)\]"/, `domain="[('id', 'in', [${TODOS.join(', ')}])]"`).replace(/Edição já inclui a Consulta, e Administrador inclui as duas\./, 'Pós, Montagem e Finanças já incluem a Consulta, e Administrador inclui todos.') }]);

  // ---------- botões só para quem pode usar ----------
  const botoes = async (model, xml, nomes) => {
    const base = um(await ck('ir.ui.view', 'search', [[['model', '=', model], ['type', '=', 'form'], ['inherit_id', '=', false]]], { order: 'priority,id' }));
    const [{ arch_db }] = await ck('ir.ui.view', 'read', [[base], ['arch_db']]);
    const ids = [...new DOMParser().parseFromString(arch_db, 'text/xml').querySelectorAll('button')].filter((b) => nomes.includes(b.getAttribute('string'))).map((b) => b.getAttribute('name'));
    const name = `Botões por perfil (${model})`, arch_base = `<data>${ids.map((i) => `<xpath expr="//button[@name='${i}']" position="attributes"><attribute name="groups">studio_customization.${xml},base.group_system</attribute></xpath>`).join('')}</data>`;
    const v = await busca('ir.ui.view', [['name', '=', name]]);
    if (v) await ck('ir.ui.view', 'write', [[v], { arch_base }]);
    else await ck('ir.ui.view', 'create', [{ name, model, type: 'form', inherit_id: base, mode: 'extension', priority: 320, arch_base }]);
    log.push(`${name}: ${ids.length}`);
  };
  await botoes('x_ejc_encontro', 'grupo_ejc_montagem', ['Adicionar']);
  await botoes('x_ejc_ficha', 'grupo_ejc_pos', ['Localizar jovem', 'Aplicar no jovem', 'Criar jovem']);
  return { log, MONT, FIN };
};
