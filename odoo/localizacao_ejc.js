// Localização da casa do jovem: latitude e longitude na ficha e no cadastro, com link para o mapa.
// Vem do formulário (botão opcional, usando o GPS do celular) e passa ao jovem ao aplicar ou criar a ficha.
// Ordem: depois de modulosEJC e telasEJC; rodar de novo se as telas forem refeitas. Pode ser repetido.
window.localizacaoEJC = async (ck) => {
  const log = [], um = (x) => (Array.isArray(x) ? x[0] : x);
  for (const model of ['x_ejc_jovem', 'x_ejc_ficha']) {
    const model_id = um(await ck('ir.model', 'search', [[['model', '=', model]]]));
    const campo = async (name, field_description, ttype, x = {}) => { if (!(await ck('ir.model.fields', 'search_count', [[['model', '=', model], ['name', '=', name]]]))) { await ck('ir.model.fields', 'create', [{ model_id, state: 'manual', name, field_description, ttype, ...x }]); log.push(model + '.' + name); } };
    await campo('x_latitude', 'Latitude', 'float'); await campo('x_longitude', 'Longitude', 'float');
    await campo('x_mapa', 'Mapa', 'char', { store: false, readonly: true, depends: 'x_latitude,x_longitude', compute: "for r in self:\n    r['x_mapa'] = 'https://www.google.com/maps?q=%.6f,%.6f' % (r.x_latitude, r.x_longitude) if r.x_latitude and r.x_longitude else False" });
    const base = um(await ck('ir.ui.view', 'search', [[['name', '=', `ejc.${model}.form`]]])), name = `Localização no mapa (${model})`;
    const v = { name, model, type: 'form', inherit_id: base, mode: 'extension', priority: 330, arch_base: `<data><xpath expr="(//field[@name='x_referencia'][not(ancestor::list)])[1]" position="after"><field name="x_mapa" string="Localização" widget="url" text="Abrir no mapa" readonly="1" invisible="not x_mapa"/><field name="x_latitude" digits="[12,6]"/><field name="x_longitude" digits="[12,6]"/></xpath></data>` };
    const id = um(await ck('ir.ui.view', 'search', [[['name', '=', name]]]));
    if (id) await ck('ir.ui.view', 'write', [[id], v]); else { await ck('ir.ui.view', 'create', [v]); log.push('tela ' + name); }
  }
  for (const nome of ['EJC: aplicar ficha no jovem', 'EJC: criar jovem da ficha']) {
    const [s] = await ck('ir.actions.server', 'search_read', [[['name', '=', nome]]], { fields: ['code'] });
    if (s.code.includes("'x_latitude'")) continue;
    if (!s.code.includes("'x_referencia', ")) throw new Error('ação mudou: ' + nome);
    await ck('ir.actions.server', 'write', [[s.id], { code: s.code.replace("'x_referencia', ", "'x_referencia', 'x_latitude', 'x_longitude', ") }]); log.push(nome);
  }
  return log;
};
