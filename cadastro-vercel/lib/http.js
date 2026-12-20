// Utilitários de resposta para as funções da Vercel (runtime Node).

export function json(res, status, body, extraHeaders = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

/** Lê o corpo JSON, aceitando req.body já parseado pela Vercel. */
export async function lerJson(req, limiteBytes = 4_000_000) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);

  const partes = [];
  let total = 0;
  for await (const parte of req) {
    total += parte.length;
    if (total > limiteBytes) throw Object.assign(new Error('Corpo grande demais'), { status: 413 });
    partes.push(parte);
  }
  return JSON.parse(Buffer.concat(partes).toString('utf8') || '{}');
}

/**
 * Bloqueia POST vindo de outros sites. Por padrão só aceita o próprio domínio;
 * ALLOWED_ORIGINS (separado por vírgula) libera domínios extras.
 */
export function origemPermitida(req) {
  const origem = req.headers.origin;
  if (!origem) return true;
  const lista = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (lista.includes(origem)) return true;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  try {
    return new URL(origem).host === host;
  } catch {
    return false;
  }
}
