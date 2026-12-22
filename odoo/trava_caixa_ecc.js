// ECC: caixa de exercício fechado não pode ser criado, alterado nem excluído (igual a lançamentos e encontros).
window.travaCaixaECC = async (ck) => {
  const model = 'x_caixa_financeiro', um = (x) => (Array.isArray(x) ? x[0] : x), log = [];
  const model_id = um(await ck('ir.model', 'search', [[['model', '=', model]]]));
  const tf = await ck('ir.model.fields', 'search', [[['model', '=', model], ['state', '=', 'manual'], ['compute', '=', false], ['related', '=', false], ['ttype', '!=', 'one2many']]]);
  const code = `if not env.context.get('ecc_ignorar_bloqueio'):\n    raise UserError("Este caixa pertence a um exercício fechado e não pode ser criado, alterado ou excluído. Para mudar, um responsável precisa reabrir o exercício.")\n`;
  const dom = "[('x_studio_exercicio.x_studio_situacao', '=', 'fechado')]";
  for (const [fim, trigger, x] of [['criar/alterar', 'on_create_or_write', { filter_domain: dom, trigger_field_ids: [[6, 0, tf]] }], ['alterar registro fechado', 'on_write', { filter_pre_domain: dom, trigger_field_ids: [[6, 0, tf]] }], ['excluir', 'on_unlink', { filter_domain: dom }]]) {
    const name = `Bloqueio exercício fechado: Caixa (${fim})`;
    if ((await ck('base.automation', 'search', [[['name', '=', name]]], { context: { active_test: false } })).length) { log.push('já existe ' + fim); continue; }
    await ck('base.automation', 'create', [{ name, model_id, trigger, ...x, action_server_ids: [[0, 0, { name: 'Bloqueio: Caixa', model_id, state: 'code', code, usage: 'base_automation' }]] }]);
    log.push('criada ' + fim);
  }
  return log;
};
