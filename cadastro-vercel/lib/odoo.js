// Cliente JSON-RPC mínimo para o Odoo (sem dependências).
// Credenciais vêm das variáveis de ambiente da Vercel.

function config() {
  const url = (process.env.ODOO_URL || '').replace(/\/+$/, '');
  const database = process.env.ODOO_DATABASE || '';
  const uid = parseInt(process.env.ODOO_UID || '0', 10);
  const apiKey = process.env.ODOO_API_KEY || '';
  if (!url || !database || !uid || !apiKey) {
    throw new Error('Configuração do Odoo incompleta (ODOO_URL, ODOO_DATABASE, ODOO_UID, ODOO_API_KEY).');
  }
  return { url, database, uid, apiKey };
}

export async function odooExecute(model, method, args = [], kwargs = {}) {
  const c = config();
  const enviar = () => fetch(c.url + '/jsonrpc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      method: 'call',
      params: {
        service: 'object',
        method: 'execute_kw',
        args: [c.database, c.uid, c.apiKey, model, method, args, kwargs]
      }
    }),
    signal: AbortSignal.timeout(20000)
  });

  // 429 = pedidos demais ao mesmo tempo. O Odoo recusou sem executar: dá para repetir sem duplicar.
  let res = await enviar();
  for (const espera of [500, 1200, 2500]) {
    if (res.status !== 429) break;
    await new Promise((ok) => setTimeout(ok, espera + Math.random() * 400));
    res = await enviar();
  }

  if (!res.ok) throw new Error(`Odoo respondeu HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) {
    const msg = data.error.data?.message || data.error.message || 'Erro desconhecido do Odoo';
    throw new Error(`Odoo [${model}.${method}]: ${msg}`);
  }
  return data.result;
}

export function odooSearchRead(model, fields, domain = [], { order = 'id asc', limit = 500 } = {}) {
  return odooExecute(model, 'search_read', [domain], { fields, order, limit });
}

export function odooCreate(model, values) {
  return odooExecute(model, 'create', [values]);
}
