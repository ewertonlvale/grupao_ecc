// Aniversários do ECC: no celular abre no calendário (antes, nos cartões) e ganha o filtro opcional "Aniversariantes de hoje".
// O filtro não liga sozinho, porque vale para todas as visões e esvaziaria o mês. Pode ser repetido.
window.aniversariosECC = async (ck) => {
  const um = (x) => (Array.isArray(x) ? x[0] : x), all = { context: { active_test: false } };
  const raiz = um(await ck('ir.ui.menu', 'search', [[['name', '=', 'ECC'], ['parent_id', '=', false]]], all));
  const [menu] = await ck('ir.ui.menu', 'search_read', [[['name', '=', 'Aniversários'], ['parent_id', '=', raiz]]], { fields: ['action'], ...all });
  await ck('ir.actions.act_window', 'write', [[+menu.action.split(',')[1]], { mobile_view_mode: 'calendar' }]);
  const base = um(await ck('ir.ui.view', 'search', [[['model', '=', 'x_encontrista'], ['type', '=', 'search'], ['mode', '=', 'primary']]], { order: 'priority,id' }));
  const name = 'ECC - Aniversários: filtro de hoje', arch_base = `<data><xpath expr="//filter[@name='studio_filter_date']" position="before"><filter name="hoje" string="Aniversariantes de hoje" domain="[('x_studio_date', '=', context_today().strftime('%Y-%m-%d'))]"/><separator/></xpath></data>`;
  const id = um(await ck('ir.ui.view', 'search', [[['name', '=', name]]], all));
  if (id) await ck('ir.ui.view', 'write', [[id], { arch_base }]);
  else await ck('ir.ui.view', 'create', [{ name, model: 'x_encontrista', type: 'search', inherit_id: base, mode: 'extension', priority: 330, arch_base }]);
};
