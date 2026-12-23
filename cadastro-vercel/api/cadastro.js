// POST /api/cadastro → valida e cria a ficha no Odoo. A foto vai dentro do registro, sem link público.

import { odooCreate } from '../lib/odoo.js';
import { MODELOS, validarEntrada, montarRegistro, nomeCasal } from '../lib/ficha.js';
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

  // Campo isca: pessoas não veem, robôs preenchem.
  if (body && body.website) return json(res, 200, { ok: true });

  const { erros, dados, fotoBase64 } = validarEntrada(body);
  if (erros.length) return json(res, 422, { ok: false, erro: 'Confira os dados informados.', erros });

  const casal = nomeCasal(dados);
  try {
    const id = await odooCreate(MODELOS.FICHA, montarRegistro(dados, fotoBase64));
    console.info('cadastro: ficha criada', { id, casal, foto: Boolean(fotoBase64) });
    return json(res, 200, { ok: true, id, casal });
  } catch (e) {
    console.error('cadastro: falha ao criar ficha no Odoo', { casal, erro: e.message });
    return json(res, 502, {
      ok: false,
      erro: 'Não conseguimos salvar a ficha agora. Seus dados continuam no formulário; tente enviar de novo em instantes.'
    });
  }
}
