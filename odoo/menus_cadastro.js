// Menu Cadastro igual no ECC e no EJC: Comunidades e Pastorais dentro dele; ECC Administrador consulta as listas compartilhadas.
window.menusCadastro = async (ck) => {
  const full = { context: { 'ir.ui.menu.full_list': true } }, log = [];
  const ler = (raiz) => ck('ir.ui.menu', 'search_read', [[['id', 'child_of', raiz]]], { fields: ['name', 'action', 'parent_id', 'group_ids'], ...full });
  const act = (id) => 'ir.actions.act_window,' + id;
  for (const [app, raiz] of [['ECC', 127], ['EJC', 201]]) {
    const ms = await ler(raiz), cad = ms.filter((m) => m.name === 'Cadastro' && !m.action && m.parent_id && m.parent_id[0] === raiz);
    if (cad.length !== 1) throw new Error(app + ': menu Cadastro não encontrado');
    for (const [a, seq] of [[216, 5], [213, 6]]) {
      const m = ms.filter((x) => x.action === act(a));
      if (m.length !== 1) throw new Error(app + ': menu da ação ' + a + ' = ' + m.length);
      await ck('ir.ui.menu', 'write', [[m[0].id], { parent_id: cad[0].id, sequence: seq }]); log.push(app + ' ' + m[0].name);
    }
    if (app === 'ECC') {
      // O grupo sai do menu Cadastro e passa para cada item: quem usa Comunidades e Pastorais não perde o acesso.
      const doSistema = ['Usuário', 'Tipo Encontro', 'Modelos de Arte'], consulta = ['Tipo de Equipe', 'Palestra', 'Habilidades'];
      for (const m of ms.filter((x) => x.parent_id && x.parent_id[0] === cad[0].id && ![act(216), act(213)].includes(x.action))) {
        const n = m.name.trim(), g = consulta.includes(n) ? [24, 4] : [4];
        if (!consulta.includes(n) && !doSistema.includes(n)) log.push('item extra só para o administrador: ' + n);
        await ck('ir.ui.menu', 'write', [[m.id], { group_ids: [[6, 0, g]] }]);
      }
      await ck('ir.ui.menu', 'write', [[cad[0].id], { group_ids: [[6, 0, []]] }]);
    }
  }
  // EJC: comunidades só para consulta
  const acl = await ck('ir.model.access', 'search', [[['model_id.model', '=', 'x_comunidade'], ['group_id', 'in', [25, 26, 27]]]]);
  await ck('ir.model.access', 'write', [acl, { perm_write: false, perm_create: false, perm_unlink: false }]);
  return log;
};
