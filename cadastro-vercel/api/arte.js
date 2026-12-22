// GET /api/arte?t=TOKEN → aniversariantes e modelos de arte ativos.
// O token vem do botão "Gerar arte de aniversário" no Odoo e vale 30 minutos.

import { dadosDaArte, tokenValido } from '../lib/arte.js';
import { json } from '../lib/http.js';

const SEM_CACHE = { 'Cache-Control': 'no-store' };
const EXPIRADO = 'Este link expirou ou não é válido. Gere a arte de novo pelo Odoo (Aniversários → Ações → Gerar arte de aniversário).';

export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { erro: 'Método não permitido' }, SEM_CACHE);

  const token = new URL(req.url, 'http://x').searchParams.get('t') || '';
  if (!tokenValido(token)) return json(res, 401, { erro: EXPIRADO }, SEM_CACHE);

  try {
    const dados = await dadosDaArte(token);
    if (!dados) return json(res, 401, { erro: EXPIRADO }, SEM_CACHE);
    if (!dados.modelos.length) return json(res, 404, { erro: dados.movimento === 'ejc' ? 'O EJC ainda não tem modelos de arte. Um administrador precisa cadastrar modelos com "Para" = Só jovem (EJC).' : 'Nenhum modelo de arte ativo no Odoo (Cadastro → Modelos de Arte).' }, SEM_CACHE);
    return json(res, 200, dados, SEM_CACHE);
  } catch (e) {
    console.error('arte:', e);
    return json(res, 502, { erro: 'Não foi possível falar com o Odoo agora. Tente de novo em instantes.' }, SEM_CACHE);
  }
}
