// Servidor de desenvolvimento: serve public/ e as funções de api/
// com Odoo e Google Drive SIMULADOS (nada sai da máquina).
//   node scripts/servidor-local.mjs   →   http://localhost:3000
// Para usar o Odoo de verdade, rode com REAL=1 e as variáveis de ambiente.

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
export const registros = [];
export const fotos = [];

if (!process.env.REAL) {
  Object.assign(process.env, {
    ODOO_URL: 'https://odoo.simulado', ODOO_DATABASE: 'db', ODOO_UID: '6', ODOO_API_KEY: 'x',
    GOOGLE_CLIENT_ID: 'c', GOOGLE_CLIENT_SECRET: 's', GOOGLE_REFRESH_TOKEN: 'r', DRIVE_PASTA_ID: 'pasta123'
  });
  const fetchReal = globalThis.fetch;
  globalThis.fetch = async (url, op = {}) => {
    const u = String(url);
    const resp = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
    if (u.startsWith('https://odoo.simulado/jsonrpc')) {
      const [, , , model, method, args] = JSON.parse(op.body).params.args;
      if (process.env.FALHAR_ODOO && method === 'create') return resp({ error: { message: 'simulado', data: { message: 'Falha simulada' } } });
      if (method === 'search_read') {
        const nomes = {
          x_comunidade: ['Matriz', 'São José', 'Santa Luzia'],
          x_habilidades: ['Música', 'Cozinha', 'Fotografia'],
          x_pastoral: ['Catequese', 'Pastoral Familiar']
        }[model] || [];
        return resp({ result: nomes.map((n, i) => ({ id: i + 1, x_name: n, display_name: n })) });
      }
      if (method === 'create') { registros.push({ model, valores: args[0] }); return resp({ result: 100 + registros.length }); }
    }
    if (u === 'https://oauth2.googleapis.com/token') return resp({ access_token: 'tok', expires_in: 3600 });
    if (u.startsWith('https://www.googleapis.com/upload/drive')) {
      const corpo = Buffer.isBuffer(op.body) ? op.body : Buffer.from(op.body);
      const meta = JSON.parse(corpo.toString('latin1').split('\r\n\r\n')[1].split('\r\n')[0]);
      fotos.push({ meta, bytes: corpo.length });
      return resp({ id: 'arquivo' + fotos.length, size: String(corpo.length) });
    }
    if (u.startsWith('https://www.googleapis.com/drive/v3/files/')) {
      fotos.push({ acao: op.method, url: u, body: op.body });
      return resp({});
    }
    return fetchReal(url, op);
  };
}

const tipos = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png' };

export function iniciar(porta = 3000) {
  const srv = http.createServer(async (req, res) => {
    const caminho = new URL(req.url, 'http://x').pathname;
    try {
      if (caminho.startsWith('/api/')) {
        const nome = caminho.slice(5).replace(/[^a-z_]/g, '');
        const mod = await import(join(raiz, 'api', nome + '.js'));
        return await mod.default(req, res);
      }
      const arq = join(raiz, 'public', caminho === '/' ? 'index.html' : caminho);
      const dados = await readFile(arq);
      res.writeHead(200, { 'Content-Type': tipos[extname(arq)] || 'application/octet-stream' });
      res.end(dados);
    } catch (e) {
      if (e.code === 'ENOENT') { res.writeHead(404); return res.end('não encontrado'); }
      console.error(e);
      res.writeHead(500); res.end('erro');
    }
  });
  return new Promise((ok) => srv.listen(porta, () => ok(srv)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  iniciar(Number(process.env.PORT) || 3000).then(() => console.log('http://localhost:' + (process.env.PORT || 3000)));
}
