// Menu "Formulário de cadastro" (ECC > Casais e EJC > Jovens) e botões de WhatsApp na ficha do casal e do jovem.
// Ordem: por último, depois de telasEJC e menusEJC. Pode ser repetido.
window.linksWhatsapp = async (ck) => {
  const log = [], um = (x) => (Array.isArray(x) ? x[0] : x);
  const busca = async (m, d) => um(await ck(m, 'search', [d], { context: { active_test: false } }));
  const modelo = (m) => busca('ir.model', [['model', '=', m]]);

  // ---------- Menus ----------
  for (const [app, pai, url] of [['ECC', 'Casais', 'https://casaiscomcristo.vercel.app/'], ['EJC', 'Jovens', 'https://jovenscomcristo.vercel.app/']]) {
    const raiz = await busca('ir.ui.menu', [['name', '=', app], ['parent_id', '=', false]]);
    const grupo = await busca('ir.ui.menu', [['name', '=', pai], ['parent_id', '=', raiz], ['child_id', '!=', false]]);
    if (!raiz || !grupo) throw new Error(`menu ${app} > ${pai} não encontrado`);
    const nome = `${app}: formulário de cadastro`;
    let acao = await busca('ir.actions.act_url', [['name', '=', nome]]);
    if (acao) await ck('ir.actions.act_url', 'write', [[acao], { url, target: 'new' }]);
    else acao = um(await ck('ir.actions.act_url', 'create', [{ name: nome, url, target: 'new' }]));
    if (!(await busca('ir.ui.menu', [['name', '=', 'Formulário de cadastro'], ['parent_id', '=', grupo]]))) {
      await ck('ir.ui.menu', 'create', [{ name: 'Formulário de cadastro', parent_id: grupo, sequence: 90, action: `ir.actions.act_url,${acao}` }]);
      log.push(`${app} > ${pai} > Formulário de cadastro`);
    }
  }

  // ---------- WhatsApp ----------
  // Sem DDD vale 86 (Teresina); celular antigo, sem o 9, ganha o 9.
  const codigo = (campo) => `n = ''.join([c for c in (record.${campo} or '') if c.isdigit()]).lstrip('0')
if len(n) in (12, 13) and n.startswith('55'):
    n = n[2:]
if len(n) in (8, 9):
    n = '86' + n
if len(n) == 10 and n[2] in '6789':
    n = n[:2] + '9' + n[2:]
if len(n) != 11:
    raise UserError("O telefone %s está incompleto ou não é celular. Corrija no cadastro para abrir o WhatsApp." % (record.${campo} or ''))
action = {'type': 'ir.actions.act_url', 'url': 'https://wa.me/55' + n, 'target': 'new'}
`;
  const botoes = async (model, base, grupos, lista) => {
    let xml = '';
    for (const [campo, rotulo, some] of lista) {
      const name = `WhatsApp: ${rotulo} (${model})`, vals = { name, model_id: await modelo(model), state: 'code', code: codigo(campo), group_ids: [[6, 0, grupos]] };
      let id = await busca('ir.actions.server', [['name', '=', name]]);
      if (id) await ck('ir.actions.server', 'write', [[id], vals]);
      else { id = um(await ck('ir.actions.server', 'create', [vals])); log.push(name); }
      xml += `<button name="${id}" type="action" string="${rotulo}" class="btn-secondary" icon="fa-whatsapp" title="Abrir a conversa no WhatsApp" invisible="${some}"/>`;
    }
    const nome = `Botões de WhatsApp (${model})`, arch_base = `<data><xpath expr="//header" position="inside">${xml}</xpath></data>`;
    const v = await busca('ir.ui.view', [['name', '=', nome]]);
    if (v) await ck('ir.ui.view', 'write', [[v], { arch_base }]);
    else await ck('ir.ui.view', 'create', [{ name: nome, model, type: 'form', inherit_id: base, mode: 'extension', priority: 310, arch_base }]);
  };
  const base = async (m) => um(await ck('ir.ui.view', 'search', [[['model', '=', m], ['type', '=', 'form'], ['inherit_id', '=', false]]], { order: 'priority,id' }));
  await botoes('x_casal', await base('x_casal'), [4, 19], [['x_studio_marido_telefone', 'Marido', 'not x_studio_marido_telefone'], ['x_studio_esposa_telefone', 'Esposa', 'not x_studio_esposa_telefone']]);
  await botoes('x_ejc_jovem', await base('x_ejc_jovem'), [4, 25], [['x_telefone', 'WhatsApp', 'not x_telefone'], ['x_responsavel_telefone', 'Responsável', 'not x_menor or not x_responsavel_telefone']]);
  return log;
};
