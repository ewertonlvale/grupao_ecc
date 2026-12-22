// POST /api/cadastro_ejc → valida e cria a ficha do jovem no Odoo.
// A foto vai dentro do registro: foto de jovem não fica com link público no Drive.
import { odooCreate } from '../lib/odoo.js';
import { MODELOS_EJC, validarJovem, montarFicha } from '../lib/ficha_ejc.js';
import { json, lerJson, origemPermitida } from '../lib/http.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { ok: false, erro: 'Método não permitido' });
  if (!origemPermitida(req)) return json(res, 403, { ok: false, erro: 'Origem não permitida' });

  let body;
  try {
    body = await lerJson(req);
  } catch (e) {
    return json(res, e.status || 400, { ok: false, erro: 'Não foi possível ler os dados enviados.' });
  }
  if (body && body.website) return json(res, 200, { ok: true }); // isca

  const { erros, dados, fotoBase64 } = validarJovem(body);
  if (erros.length) return json(res, 422, { ok: false, erro: 'Confira os dados informados.', erros });

  try {
    const id = await odooCreate(MODELOS_EJC.FICHA, montarFicha(dados, fotoBase64));
    console.info('cadastro_ejc: ficha criada', { id }); // sem nome: pode ser menor de idade
    return json(res, 200, { ok: true });
  } catch (e) {
    console.error('cadastro_ejc: falha ao criar ficha no Odoo', { erro: e.message });
    return json(res, 502, { ok: false, erro: 'Não conseguimos salvar a ficha agora. Seus dados continuam no formulário; tente enviar de novo em instantes.' });
  }
}
