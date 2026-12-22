// POST /api/foto_casal → aviso do Odoo: { _id: casal } com foto nova para o Drive.
// GET  /api/foto_casal → uma vez por dia (vercel.json), leva fotos que ficaram paradas.
//
// Não recebe foto nem devolve dados: só processa o que já está pendente no Odoo.

import { driveConfigurado } from '../lib/drive.js';
import { moverFotosPendentes } from '../lib/foto_casal.js';
import { json, lerJson } from '../lib/http.js';

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') return json(res, 405, { ok: false });
  if (!driveConfigurado()) return json(res, 503, { ok: false, erro: 'Drive não configurado' });

  let id = 0;
  if (req.method === 'POST') {
    try {
      id = Number((await lerJson(req, 100_000))._id);
    } catch {
      id = NaN;
    }
    if (!Number.isInteger(id) || id <= 0) return json(res, 400, { ok: false, erro: 'Aviso inválido' });
  }
  try {
    const { falha } = await moverFotosPendentes(id);
    return json(res, falha ? 502 : 200, { ok: !falha }, { 'Cache-Control': 'no-store' });
  } catch (e) {
    console.error('foto_casal:', e.message);
    return json(res, 502, { ok: false });
  }
}
