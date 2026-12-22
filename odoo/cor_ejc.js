// Cor do círculo no EJC: mais opções no Círculo e campo Cor no Jovem e na Ficha Cadastral.
// O jovem que está num círculo recebe a cor do círculo; sem círculo, a cor é a informada.
// Ordem: depois de telasEJC e modulosEJC (que já trazem o campo nas telas). Pode ser repetido.
window.corEJC = async (ck) => {
  const log = {}, um = (x) => (Array.isArray(x) ? x[0] : x);
  const CORES = ['Amarelo', 'Azul', 'Verde', 'Vermelho', 'Laranja', 'Rosa', 'Roxo'];
  const campo = async (model, name) => um(await ck('ir.model.fields', 'search', [[['model', '=', model], ['name', '=', name]]]));
  const modelo = async (model) => um(await ck('ir.model', 'search', [[['model', '=', model]]]));
  // opções que faltam no círculo
  const fc = await campo('x_ejc_circulo', 'x_cor');
  const tem = (await ck('ir.model.fields.selection', 'search_read', [[['field_id', '=', fc]]], { fields: ['value'] })).map((s) => s.value);
  for (const c of CORES) if (!tem.includes(c)) await ck('ir.model.fields.selection', 'create', [{ field_id: fc, value: c, name: c, sequence: CORES.indexOf(c) }]);
  // campos
  for (const m of ['x_ejc_jovem', 'x_ejc_ficha']) if (!(await campo(m, 'x_cor')))
    await ck('ir.model.fields', 'create', [{ model_id: await modelo(m), state: 'manual', name: 'x_cor', field_description: 'Cor', ttype: 'selection', selection_ids: CORES.map((c, i) => [0, 0, { value: c, name: c, sequence: i }]) }]);
  if (!(await campo('x_ejc_ficha', 'x_atual_cor')))
    await ck('ir.model.fields', 'create', [{ model_id: await modelo('x_ejc_ficha'), state: 'manual', name: 'x_atual_cor', field_description: '★ Cor', ttype: 'selection', related: 'x_jovem.x_cor', readonly: true, store: false }]);
  // a cor acompanha o círculo
  const regra = async (nome, trecho) => {
    const a = (await ck('base.automation', 'search_read', [[['name', '=', nome]]], { fields: ['action_server_ids'] }))[0];
    const [s] = await ck('ir.actions.server', 'read', [a.action_server_ids, ['code']]);
    if (!s.code.includes("{'x_cor'")) await ck('ir.actions.server', 'write', [[s.id], { code: s.code.trimEnd() + '\n' + trecho }]);
  };
  await regra('EJC: conferir jovem', "    if r.x_circulo.x_cor and r.x_cor != r.x_circulo.x_cor:\n        r.write({'x_cor': r.x_circulo.x_cor})\n");
  await regra('EJC: conferir círculo', "    fora = r.with_context(active_test=False).x_jovens.filtered(lambda j: r.x_cor and j.x_cor != r.x_cor)\n    if fora:\n        fora.write({'x_cor': r.x_cor})\n");
  // quem já está num círculo
  log.preenchidos = 0;
  for (const c of await ck('x_ejc_circulo', 'search_read', [[['x_cor', '!=', false]]], { fields: ['x_cor'], context: { active_test: false } })) {
    const ids = await ck('x_ejc_jovem', 'search', [[['x_circulo', '=', c.id], ['x_cor', '!=', c.x_cor]]], { context: { active_test: false } });
    if (ids.length) { await ck('x_ejc_jovem', 'write', [ids, { x_cor: c.x_cor }]); log.preenchidos += ids.length; }
  }
  return log;
};
