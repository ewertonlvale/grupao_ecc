// GET /api/opcoes → comunidades, habilidades e pastorais para o formulário.
// Fica em cache na borda da Vercel por 10 min para não bater no Odoo a cada visita.

import { odooSearchRead } from '../lib/odoo.js';
import { MODELOS } from '../lib/ficha.js';
import { EMPRESA_EJC } from '../lib/ficha_ejc.js';
import { json } from '../lib/http.js';

const CAMPOS = ['id', 'x_name', 'display_name'];
const simplificar = (lista) =>
  (lista || []).map((r) => ({ id: r.id, nome: r.x_name || r.display_name || `#${r.id}` }));

export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { erro: 'Método não permitido' });

  try {
    const [comunidades, habilidades, pastorais] = await Promise.all([
      odooSearchRead(MODELOS.COMUNIDADE, CAMPOS, [], { order: 'x_name asc' }),
      odooSearchRead(MODELOS.HABILIDADES, CAMPOS, [], { order: 'x_name asc' }),
      odooSearchRead(MODELOS.PASTORAIS, CAMPOS, [['x_studio_company_id', '!=', EMPRESA_EJC]], { order: 'x_name asc' })
    ]);

    return json(
      res,
      200,
      {
        comunidades: simplificar(comunidades),
        habilidades: simplificar(habilidades),
        pastorais: simplificar(pastorais)
      },
      { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600' }
    );
  } catch (e) {
    console.error('opcoes:', e);
    return json(res, 502, { erro: 'Não foi possível carregar as listas agora. Tente novamente em instantes.' });
  }
}
