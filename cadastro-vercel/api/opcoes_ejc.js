// GET /api/opcoes_ejc → comunidades, habilidades e pastorais do EJC para o formulário dos jovens.
import { odooSearchRead } from '../lib/odoo.js';
import { MODELOS } from '../lib/ficha.js';
import { MODELOS_EJC, EMPRESA_EJC } from '../lib/ficha_ejc.js';
import { json } from '../lib/http.js';

const simplificar = (lista) => (lista || []).map((r) => ({ id: r.id, nome: r.x_name || `#${r.id}` }));

export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { erro: 'Método não permitido' });
  try {
    const [comunidades, habilidades, pastorais] = await Promise.all([
      odooSearchRead(MODELOS.COMUNIDADE, ['id', 'x_name'], [], { order: 'x_name asc' }),
      odooSearchRead(MODELOS_EJC.HABILIDADES, ['id', 'x_name'], [], { order: 'x_name asc' }),
      odooSearchRead(MODELOS.PASTORAIS, ['id', 'x_name'], [['x_studio_company_id', '=', EMPRESA_EJC]], { order: 'x_name asc' })
    ]);
    return json(res, 200, { comunidades: simplificar(comunidades), habilidades: simplificar(habilidades), pastorais: simplificar(pastorais) }, { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600' });
  } catch (e) {
    console.error('opcoes_ejc:', e);
    return json(res, 502, { erro: 'Não foi possível carregar as listas agora. Tente novamente em instantes.' });
  }
}
