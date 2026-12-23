// Perfil "Tios Apoio" do EJC (decisão do Ewerton, 23/12/2026): só ele consulta os tios e os coloca nos encontros.
// Os outros perfis, inclusive o Administrador do EJC, veem o nome dos tios no encontro, sem telefone, endereço nem ficha.
// Ordem: por último, depois de perfisEJC e das telas (rodar de novo se elas forem refeitas). Pode ser repetido.
window.tiosApoio = async (ck) => {
  const log = [], um = (x) => (Array.isArray(x) ? x[0] : x), all = { context: { active_test: false } };
  const busca = async (m, d) => um(await ck(m, 'search', [d], all)) || 0;
  const CONSULTA = 25, POS = 26, ADMIN = 27, MONT = 28, FIN = 29, SISTEMA = 4;

  // ---------- grupo ----------
  let T = (await ck('ir.model.data', 'search_read', [[['module', '=', 'studio_customization'], ['name', '=', 'grupo_ejc_tios']]], { fields: ['res_id'] }))[0]?.res_id;
  if (!T) {
    const [{ privilege_id }] = await ck('res.groups', 'read', [[CONSULTA], ['privilege_id']]);
    const [priv] = await ck('res.groups.privilege', 'read', [[privilege_id[0]], ['name', 'category_id']]);
    const p = um(await ck('res.groups.privilege', 'create', [{ name: priv.name, category_id: priv.category_id && priv.category_id[0] }]));
    T = um(await ck('res.groups', 'create', [{ name: 'Tios Apoio', privilege_id: p, implied_ids: [[6, 0, [CONSULTA]]] }]));
    await ck('ir.model.data', 'create', [{ module: 'studio_customization', name: 'grupo_ejc_tios', model: 'res.groups', res_id: T, noupdate: true }]);
    log.push('grupo ' + T);
  }
  await ck('res.groups', 'write', [[T], { comment: 'Consulta + dados dos tios (telefone, endereço, encontro) e inclusão dos tios nos encontros do EJC.' }]);
  await ck('res.groups', 'write', [[ADMIN], { implied_ids: [[3, T]], comment: 'Consulta, Pós, Montagem e Finanças, mais usuários, habilidades, exclusões e reabertura de exercício fechado. Não inclui Tios Apoio.' }]);
  await ck('res.groups', 'write', [[CONSULTA], { comment: 'Vê os dados do EJC da sua paróquia, inclusive o financeiro, sem alterar. Dos tios, vê só o nome nos encontros.' }]);
  const SIM = 'studio_customization.grupo_ejc_tios,base.group_system', NAO = '!studio_customization.grupo_ejc_tios,!base.group_system';

  // ---------- permissões ----------
  const mid = {}; for (const m of ['x_ejc_tios', 'x_ejc_participacao', 'x_ejc_vigilia']) mid[m] = await busca('ir.model', [['model', '=', m]]);
  const antigo = await ck('ir.model.access', 'search', [[['model_id', '=', mid.x_ejc_tios], ['group_id', 'not in', [T, SISTEMA]]]]);
  if (antigo.length) { await ck('ir.model.access', 'unlink', [antigo]); log.push('tios fechados para os outros perfis'); }
  for (const [m, p] of [['x_ejc_tios', [true, false, false, false]], ['x_ejc_participacao', [true, true, true, true]], ['x_ejc_vigilia', [true, true, true, true]]]) {
    const v = { name: `ejc_tios_${m}`, model_id: mid[m], group_id: T, perm_read: p[0], perm_write: p[1], perm_create: p[2], perm_unlink: p[3] }, id = await busca('ir.model.access', [['model_id', '=', mid[m]], ['group_id', '=', T]]);
    if (id) await ck('ir.model.access', 'write', [[id], v]); else await ck('ir.model.access', 'create', [v]);
  }
  // Montagem mexe nos jovens; Tios Apoio, nos tios; quem tem os dois, em ambos
  const regra = async (name, m, domain_force, g, so_ler) => { const v = { name, model_id: mid[m], domain_force, groups: [[6, 0, [g]]], perm_read: so_ler, perm_write: !so_ler, perm_create: !so_ler, perm_unlink: !so_ler }, id = await busca('ir.rule', [['name', '=', name]]); if (id) await ck('ir.rule', 'write', [[id], v]); else { await ck('ir.rule', 'create', [v]); log.push('regra ' + name); } };
  for (const m of ['x_ejc_participacao', 'x_ejc_vigilia']) {
    await regra(`EJC: consulta (${m})`, m, "[(1, '=', 1)]", CONSULTA, true);
    await regra(`EJC: Montagem altera jovens (${m})`, m, "[('x_tipo', '!=', 'tios')]", MONT, false);
    await regra(`EJC: Tios Apoio altera tios (${m})`, m, "[('x_tipo', '=', 'tios')]", T, false);
    await regra(`EJC: sistema altera (${m})`, m, "[(1, '=', 1)]", SISTEMA, false);
    await regra(`EJC: sistema lê (${m})`, m, "[(1, '=', 1)]", SISTEMA, true);
    // o vínculo com o cadastro dos tios nem é enviado aos outros perfis; o nome vai em "Quem serviu"
    const f = await busca('ir.model.fields', [['model', '=', m], ['name', '=', 'x_tios']]);
    await ck('ir.model.fields', 'write', [[f], { groups: [[6, 0, [T, SISTEMA]]] }]);
  }
  const tel = await busca('ir.model.fields', [['model', '=', 'x_ejc_participacao'], ['name', '=', 'x_telefones']]);
  await ck('ir.model.fields', 'write', [[tel], { compute: `pode = self.env.user.has_group('studio_customization.grupo_ejc_tios') or self.env.user.has_group('base.group_system')
for r in self:
    if r.x_tipo == 'tios':
        t = r.sudo().x_tios
        r['x_telefones'] = ' / '.join([n for n in [t.x_tio_telefone, t.x_tia_telefone] if n]) if pode else ''
    else:
        r['x_telefones'] = r.x_jovem.x_telefone or ''
` }]);

  // ---------- telas ----------
  const troca = async (name, pares) => {
    const [v] = await ck('ir.ui.view', 'search_read', [[['name', '=', name]]], { fields: ['arch_db'] });
    if (!v) throw new Error('tela ' + name);
    if (v.arch_db.includes('grupo_ejc_tios')) return;
    let a = v.arch_db; for (const [de, para] of pares) { if (!de.test(a)) throw new Error(`${name}: ${de}`); de.lastIndex = 0; a = a.replace(de, para); }
    await ck('ir.ui.view', 'write', [[v.id], { arch_base: a }]); log.push('tela ' + name);
  };
  const quem = (rot) => [
    [/<field name="x_tipo" (widget="radio" [^>]*)\/>/g, `<field name="x_tipo" $1 groups="${SIM}"/><field name="x_tipo" groups="${NAO}" invisible="1"/>`],
    [/<field name="x_tios" ([^>]*)\/>/g, `<field name="x_tios" $1 groups="${SIM}"/><field name="x_pessoa" string="Tios" readonly="1" invisible="x_tipo != 'tios'" groups="${NAO}"/>`],
  ];
  await troca('ejc.x_ejc_encontro.form', quem()); await troca('ejc.x_ejc_participacao.form', quem()); await troca('ejc.x_ejc_vigilia.form', quem());
  const vinculo = (c) => [[new RegExp(`<field name="${c}" (options="[^"]*")\\/>`, 'g'), `<field name="${c}" $1 groups="${SIM}"/><field name="${c}" readonly="1" options="{'no_open': True, 'no_create': True}" invisible="not ${c}" groups="${NAO}"/>`]];
  await troca('ejc.x_ejc_jovem.form', vinculo('x_pais')); await troca('ejc.x_ejc_lancamento.form', vinculo('x_tios'));
  await troca('ejc.x_ejc_lancamento.search', [[/<field name="x_tios"\/>/g, `<field name="x_tios" groups="${SIM}"/>`]]);

  // ---------- botão Adicionar e menu ----------
  const [bt] = await ck('ir.ui.view', 'search_read', [[['name', '=', 'Botões por perfil (x_ejc_encontro)']]], { fields: ['arch_db'] });
  if (!bt.arch_db.includes('grupo_ejc_tios')) await ck('ir.ui.view', 'write', [[bt.id], { arch_base: bt.arch_db.replace('studio_customization.grupo_ejc_montagem,', 'studio_customization.grupo_ejc_montagem,studio_customization.grupo_ejc_tios,') }]);
  const add = await busca('ir.actions.server', [['name', '=', 'EJC: nova participação no encontro']]);
  await ck('ir.actions.server', 'write', [[add], { group_ids: [[6, 0, [MONT, T, SISTEMA]]], code: `# quem só tem o perfil Tios Apoio já começa em Tios
so_tios = env.user.has_group('studio_customization.grupo_ejc_tios') and not env.user.has_group('studio_customization.grupo_ejc_montagem') and not env.user.has_group('base.group_system')
ctx = {'default_x_encontro': record.id}
if so_tios:
    ctx['default_x_tipo'] = 'tios'
action = {
    'type': 'ir.actions.act_window',
    'name': 'Nova Participação',
    'res_model': 'x_ejc_participacao',
    'view_mode': 'form',
    'views': [(False, 'form')],
    'target': 'new',
    'context': ctx,
}
` }]);
  const menu = await busca('ir.ui.menu', [['name', '=', 'Tios'], ['parent_id.name', '=', 'Jovens']]);
  await ck('ir.ui.menu', 'write', [[menu], { group_ids: [[6, 0, [T, SISTEMA]]] }]);

  // ---------- cadastro de usuários ----------
  const TODOS = [CONSULTA, POS, MONT, FIN, T, ADMIN];
  for (const s of await ck('ir.actions.server', 'search_read', [[['model_name', '=', 'x_usuario_paroquia'], ['code', 'ilike', 'PERFIS_EJC']]], { fields: ['code'] }))
    await ck('ir.actions.server', 'write', [[s.id], { code: s.code.replace(/PERFIS_EJC = \[[^\]]*\]/, `PERFIS_EJC = [${TODOS.join(', ')}]`) }]);
  const perfis = await busca('ir.model.fields', [['model', '=', 'x_usuario_paroquia'], ['name', '=', 'x_studio_perfis']]);
  await ck('ir.model.fields', 'write', [[perfis], { domain: `[('id', 'in', [19, 20, 21, 22, 23, 24, ${TODOS.join(', ')}])]` }]);
  const [tu] = await ck('ir.ui.view', 'search_read', [[['name', '=', 'ejc.x_usuario_paroquia.form']]], { fields: ['arch_db'] });
  await ck('ir.ui.view', 'write', [[tu.id], { arch_base: tu.arch_db.replace(/domain="\[\('id', 'in', \[[^\]]*\]\)\]"/, `domain="[('id', 'in', [${TODOS.join(', ')}])]"`).replace('Pós, Montagem e Finanças já incluem', 'Pós, Montagem, Finanças e Tios Apoio já incluem').replace(/Administrador inclui todos\./, 'Administrador inclui todos, menos Tios Apoio.') }]);
  return { log, T };
};
