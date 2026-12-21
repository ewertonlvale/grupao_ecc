// GET /api/arte_imagem?t=TOKEN&modelo=ID → imagem de fundo do modelo
// GET /api/arte_imagem?t=TOKEN&modelo=ID&mascara=1|2 → máscara da vaga de foto
// GET /api/arte_imagem?t=TOKEN&foto=ID   → foto do casal do encontrista (vinda do Drive)
//
// As imagens passam pelo servidor para ficarem no mesmo domínio da página:
// assim o navegador deixa gerar o PNG final a partir delas.

import { imagemDoModelo, fotoDoEncontrista, tipoImagem, tokenValido } from '../lib/arte.js';
import { json } from '../lib/http.js';

const SEM_CACHE = { 'Cache-Control': 'no-store' };

export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { erro: 'Método não permitido' }, SEM_CACHE);

  const q = new URL(req.url, 'http://x').searchParams;
  const token = q.get('t') || '';
  const modelo = parseInt(q.get('modelo') || '', 10);
  const foto = parseInt(q.get('foto') || '', 10);
  const mascara = q.get('mascara');
  const qual = mascara === '1' ? 'mascara1' : mascara === '2' ? 'mascara2' : 'fundo';
  if (!tokenValido(token) || (!(modelo > 0) && !(foto > 0))) return json(res, 400, { erro: 'Pedido inválido' }, SEM_CACHE);

  try {
    const buf = modelo > 0 ? await imagemDoModelo(token, modelo, qual) : await fotoDoEncontrista(token, foto);
    const tipo = buf && tipoImagem(buf);
    if (!tipo) return json(res, 404, { erro: 'Imagem não encontrada' }, SEM_CACHE);
    res.statusCode = 200;
    res.setHeader('Content-Type', tipo);
    res.setHeader('Cache-Control', 'private, max-age=1800');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(buf);
  } catch (e) {
    console.error('arte_imagem:', { modelo, foto, erro: e.message });
    return json(res, 502, { erro: 'Não foi possível carregar a imagem agora.' }, SEM_CACHE);
  }
}
