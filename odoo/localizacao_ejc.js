// Localização da casa do jovem: link para o mapa na ficha e no cadastro, e visão de mapa em EJC > Jovens.
// A latitude e a longitude vêm do formulário (botão opcional, GPS do celular) e passam ao jovem ao aplicar ou criar a ficha.
// A visão de mapa do Odoo só aceita pontos ligados a um contato (res.partner). Por isso cada jovem com localização ganha um
// contato sem nome próprio, da filial do EJC: a regra de empresa do Odoo impede que o ECC o veja.
// Ordem: depois de modulosEJC e telasEJC; rodar de novo se as telas forem refeitas. Pode ser repetido.
window.localizacaoEJC = async (ck) => {
  const log = [], um = (x) => (Array.isArray(x) ? x[0] : x), all = { context: { active_test: false } };
  const mid = {};
  for (const model of ['x_ejc_jovem', 'x_ejc_ficha']) {
    const model_id = mid[model] = um(await ck('ir.model', 'search', [[['model', '=', model]]]));
    const campo = async (name, field_description, ttype, x = {}) => { if (!(await ck('ir.model.fields', 'search_count', [[['model', '=', model], ['name', '=', name]]]))) { await ck('ir.model.fields', 'create', [{ model_id, state: 'manual', name, field_description, ttype, ...x }]); log.push(model + '.' + name); } };
    await campo('x_latitude', 'Latitude', 'float'); await campo('x_longitude', 'Longitude', 'float');
    await campo('x_mapa', 'Mapa', 'char', { store: false, readonly: true, depends: 'x_latitude,x_longitude', compute: "for r in self:\n    r['x_mapa'] = 'https://www.google.com/maps?q=%.6f,%.6f' % (r.x_latitude, r.x_longitude) if r.x_latitude and r.x_longitude else False" });
    // sem o ponto do celular, procura pelo endereço escrito
    await campo('x_mapa_busca', 'Busca no mapa', 'char', { store: false, readonly: true, depends: 'x_rua,x_numero,x_bairro', compute: "for r in self:\n    t = ' '.join([p for p in [r.x_rua, r.x_numero, r.x_bairro] if p])\n    t = ''.join([c if c.isalnum() else ' ' for c in t])\n    r['x_mapa_busca'] = 'https://www.google.com/maps/search/?api=1&query=' + '+'.join((t + ' Teresina PI').split()) if r.x_rua else False" });
    const base = um(await ck('ir.ui.view', 'search', [[['name', '=', `ejc.${model}.form`]]])), name = `Localização no mapa (${model})`;
    const v = { name, model, type: 'form', inherit_id: base, mode: 'extension', priority: 330, arch_base: `<data><xpath expr="(//field[@name='x_referencia'][not(ancestor::list)])[1]" position="after"><field name="x_mapa" string="Localização" widget="url" text="Abrir no mapa" readonly="1" invisible="not x_mapa"/><field name="x_mapa_busca" string="Localização" widget="url" text="Procurar o endereço no mapa" readonly="1" invisible="x_mapa or not x_mapa_busca"/><field name="x_latitude" digits="[12,6]" groups="base.group_no_one"/><field name="x_longitude" digits="[12,6]" groups="base.group_no_one"/></xpath></data>` };
    const id = um(await ck('ir.ui.view', 'search', [[['name', '=', name]]]));
    if (id) await ck('ir.ui.view', 'write', [[id], v]); else { await ck('ir.ui.view', 'create', [v]); log.push('tela ' + name); }
    if (model === 'x_ejc_jovem') await campo('x_ponto', 'Ponto no mapa', 'many2one', { relation: 'res.partner', on_delete: 'set null' });
  }
  for (const nome of ['EJC: aplicar ficha no jovem', 'EJC: criar jovem da ficha']) {
    const [s] = await ck('ir.actions.server', 'search_read', [[['name', '=', nome]]], { fields: ['code'] });
    if (s.code.includes("'x_latitude'")) continue;
    if (!s.code.includes("'x_referencia', ")) throw new Error('ação mudou: ' + nome);
    await ck('ir.actions.server', 'write', [[s.id], { code: s.code.replace("'x_referencia', ", "'x_referencia', 'x_latitude', 'x_longitude', ") }]); log.push(nome);
  }

  // ---------- ponto do mapa ----------
  const J = 'x_ejc_jovem', gatilho = await ck('ir.model.fields', 'search', [[['model', '=', J], ['name', 'in', ['x_latitude', 'x_longitude', 'x_company_id']]]]);
  const auto = async (name, trigger, code, x = {}) => {
    const a = (await ck('base.automation', 'search_read', [[['name', '=', name]]], { fields: ['action_server_ids'], ...all }))[0];
    if (a) return ck('ir.actions.server', 'write', [a.action_server_ids, { code }]);
    await ck('base.automation', 'create', [{ name, model_id: mid[J], trigger, ...x, action_server_ids: [[0, 0, { name, model_id: mid[J], state: 'code', code, usage: 'base_automation' }]] }]); log.push('regra ' + name);
  };
  await auto('EJC: ponto do jovem no mapa', 'on_create_or_write', `for r in records.sudo():
    if r.x_latitude and r.x_longitude:
        vals = {'name': 'Localização (EJC)', 'partner_latitude': r.x_latitude, 'partner_longitude': r.x_longitude, 'company_id': r.x_company_id.id or env.company.id}
        if r.x_ponto:
            r.x_ponto.write(vals)
        else:
            r.write({'x_ponto': env['res.partner'].sudo().create(vals).id})
    elif r.x_ponto:
        p = r.x_ponto
        r.write({'x_ponto': False})
        p.unlink()
`, { trigger_field_ids: [[6, 0, gatilho]] });
  await auto('EJC: excluir ponto do jovem', 'on_unlink', "records.sudo().mapped('x_ponto').unlink()\n");
  const vm = { name: 'ejc.x_ejc_jovem.map', model: J, type: 'map', priority: 10, arch_base: '<map string="Jovens no mapa" res_partner="x_ponto" hide_address="1" panel_title="Jovens com localização" default_order="x_name"><field name="x_telefone" string="Telefone"/><field name="x_rua" string="Rua"/><field name="x_numero" string="Número"/><field name="x_bairro" string="Bairro"/></map>' };
  const im = um(await ck('ir.ui.view', 'search', [[['name', '=', vm.name]]]));
  if (im) await ck('ir.ui.view', 'write', [[im], vm]); else { await ck('ir.ui.view', 'create', [vm]); log.push('visão de mapa'); }
  const acao = um(await ck('ir.actions.act_window', 'search', [[['res_model', '=', J], ['name', '=', 'Jovens']]]));
  await ck('ir.actions.act_window', 'write', [[acao], { view_mode: 'list,kanban,map,form' }]);
  return log;
};
