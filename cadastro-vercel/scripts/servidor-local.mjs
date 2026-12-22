// Servidor de desenvolvimento: serve public/ e as funções de api/
// com Odoo e Google Drive SIMULADOS (nada sai da máquina).
//   node scripts/servidor-local.mjs   →   http://localhost:3000
// Para usar o Odoo de verdade, rode com REAL=1 e as variáveis de ambiente.

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
export const casaisFoto = new Map();
export const registros = [];
export const fotos = [];

// ---- Arte de aniversário: dados simulados ----
// Tokens de teste: ARTE_TOKEN (2 aniversariantes, um com foto) e ARTE_TOKEN_UM (1, sem foto).
// Qualquer outro token é tratado como expirado. Para ver as artes de verdade no teste local,
// aponte ARTE_FUNDOS="fundo1.jpg,fundo2.jpg" e ARTE_FOTO="foto.jpg" para arquivos da máquina.
export const ARTE_TOKEN = '11111111-1111-4111-8111-111111111111';
export const ARTE_TOKEN_UM = '22222222-2222-4222-8222-222222222222';
export const ARTE_TOKEN_EJC = '44444444-4444-4444-8444-444444444444';
const JPEG_MINIMO = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD0CiiitjI//9k=';
const lerOu = (caminho) => { try { return caminho ? readFileSync(caminho).toString('base64') : JPEG_MINIMO; } catch { return JPEG_MINIMO; } };
const fundosArte = (process.env.ARTE_FUNDOS || '').split(',');
const ENCONTRISTAS = [
  { id: 11, x_name: 'João Batista', x_studio_tipo: 'MARIDO', x_studio_casal: [5, 'João Batista e Marcela'], x_studio_casal_foto: 'https://drive.google.com/thumbnail?id=FOTOJOAOMARCELA123&sz=w800', x_studio_company_id: [1, 'ECC Aparecida'], token: ARTE_TOKEN },
  { id: 12, x_name: 'Marcela', x_studio_tipo: 'ESPOSA', x_studio_casal: [5, 'João Batista e Marcela'], x_studio_casal_foto: 'https://drive.google.com/thumbnail?id=FOTOJOAOMARCELA123&sz=w800', x_studio_company_id: [1, 'ECC Aparecida'] },
  { id: 21, x_name: 'Bernardina (Dina)', x_studio_tipo: 'ESPOSA', x_studio_casal: [8, 'Adão e Bernardina'], x_studio_casal_foto: false, x_studio_company_id: [1, 'ECC Aparecida'], token: ARTE_TOKEN },
  { id: 22, x_name: 'Adão', x_studio_tipo: 'MARIDO', x_studio_casal: [8, 'Adão e Bernardina'], x_studio_casal_foto: false, x_studio_company_id: [1, 'ECC Aparecida'] },
  { id: 31, x_name: 'Nonato', x_studio_tipo: 'MARIDO', x_studio_casal: [9, 'Nonato e Adelaide'], x_studio_casal_foto: false, x_studio_company_id: [1, 'ECC Aparecida'], token: ARTE_TOKEN_UM },
  { id: 32, x_name: 'Adelaide', x_studio_tipo: 'ESPOSA', x_studio_casal: [9, 'Nonato e Adelaide'], x_studio_casal_foto: false, x_studio_company_id: [1, 'ECC Aparecida'] }
];
const PEDIDOS_EJC = [
  { id: 71, x_name: 'Ana (Aninha)', x_tem_foto: true, x_foto: JPEG_MINIMO, token: ARTE_TOKEN_EJC },
  { id: 72, x_name: 'Pedro', x_tem_foto: false, x_foto: false, token: ARTE_TOKEN_EJC }
];
const MODELOS_ARTE = [
  { id: 1, x_name: 'Polaroid azul', x_descricao: 'com foto · 1 pessoa', x_sequence: 1, x_largura: 1080, x_altura: 1080, x_max_pessoas: 1, x_tem_foto: true,
    x_foto_cx: 250.5, x_foto_cy: 507.8, x_foto_largura: 460, x_foto_altura: 526, x_foto_angulo: -6.59,
    x_nome_cx: 243.7, x_nome_cy: 840.8, x_nome_largura: 330, x_nome_altura: 112, x_nome_angulo: -6.59,
    x_nome_modo: 'quebra', x_nome_linhas: 2, x_nome_fonte: 'Fredoka', x_nome_peso: 600, x_nome_cor: '#34499A', x_nome_tam_max: 48, x_nome_tam_min: 24 },
  { id: 2, x_name: 'Confete azul', x_descricao: 'sem foto · até 3 pessoas', x_sequence: 2, x_largura: 1080, x_altura: 1350, x_max_pessoas: 3, x_tem_foto: false,
    x_foto_cx: 0, x_foto_cy: 0, x_foto_largura: 0, x_foto_altura: 0, x_foto_angulo: 0,
    x_nome_cx: 410, x_nome_cy: 615, x_nome_largura: 600, x_nome_altura: 175, x_nome_angulo: 0,
    x_nome_modo: 'lista', x_nome_linhas: 0, x_nome_fonte: 'Poppins', x_nome_peso: 600, x_nome_cor: '#12487D', x_nome_tam_max: 56, x_nome_tam_min: 26 },
  { id: 3, x_name: 'Modelo EJC', x_publico: 'jovem', x_descricao: 'com foto · 1 jovem', x_sequence: 3, x_largura: 1080, x_altura: 1080, x_max_pessoas: 1, x_tem_foto: true,
    x_foto_cx: 540, x_foto_cy: 450, x_foto_largura: 500, x_foto_altura: 500, x_foto_angulo: 0,
    x_nome_cx: 540, x_nome_cy: 800, x_nome_largura: 800, x_nome_altura: 120, x_nome_angulo: 0,
    x_nome_modo: 'quebra', x_nome_linhas: 2, x_nome_fonte: 'Fredoka', x_nome_peso: 600, x_nome_cor: '#34499A', x_nome_tam_max: 60, x_nome_tam_min: 30 }
];
// ARTE_MODELOS=arquivo.json troca os 2 modelos de exemplo por registros no formato do Odoo
// (com x_fundo_arquivo / x_mascara1_arquivo / x_mascara2_arquivo apontando para imagens).
const modelosArte = () => (process.env.ARTE_MODELOS ? JSON.parse(readFileSync(process.env.ARTE_MODELOS, 'utf8')) : MODELOS_ARTE);
export const consultasOdoo = [];
function simularArte(model, args, kwargs) {
  const dominio = args[0] || [];
  const termo = (campo) => dominio.find((t) => Array.isArray(t) && t[0] === campo);
  const escolher = (r) => Object.fromEntries(['id', ...(kwargs.fields || [])].map((f) => [f, r[f]]));
  if (model === 'x_encontrista') {
    const tok = termo('x_studio_token_arte');
    if (tok) return ENCONTRISTAS.filter((e) => e.token && e.token === tok[2]).map(escolher);
    const casal = termo('x_studio_casal');
    if (casal) return ENCONTRISTAS.filter((e) => casal[2].includes(e.x_studio_casal[0])).map(escolher);
    return [];
  }
  if (model === 'x_ejc_arte') {
    const tok = termo('x_token');
    const porId = termo('id');
    return PEDIDOS_EJC.filter((p) => tok && p.token === tok[2] && (!porId || p.id === porId[2])).map(escolher);
  }
  if (model === 'x_modelo_arte') {
    const porId = termo('id');
    return modelosArte().filter((m) => !porId || m.id === porId[2])
      .map((m) => escolher({
        ...m,
        x_fundo: m.x_fundo_arquivo ? lerOu(m.x_fundo_arquivo) : lerOu(fundosArte[m.id - 1]),
        x_foto_mascara: m.x_mascara1_arquivo ? lerOu(m.x_mascara1_arquivo) : false,
        x_foto2_mascara: m.x_mascara2_arquivo ? lerOu(m.x_mascara2_arquivo) : false,
        x_tem_mascara: Boolean(m.x_mascara1_arquivo),
        x_tem_mascara2: Boolean(m.x_mascara2_arquivo)
      }));
  }
  return null;
}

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
      if (Number(process.env.RECUSAR) > 0) { process.env.RECUSAR = String(process.env.RECUSAR - 1); return resp({}, 429); }
      const [, , , model, method, args] = JSON.parse(op.body).params.args;
      if (process.env.FALHAR_ODOO && method === 'create') return resp({ error: { message: 'simulado', data: { message: 'Falha simulada' } } });
      if (model === 'x_casal' && casaisFoto.size) {
        if (method === 'search_read') {
          const porId = args[0].find((t) => t[0] === 'id');
          if (casaisFoto.demora > 0) { casaisFoto.demora--; return resp({ result: [] }); }
          return resp({ result: [...casaisFoto.values()].filter((c) => c.x_studio_foto && (porId[1] === '=' ? c.id === porId[2] : c.id !== porId[2])) });
        }
        if (process.env.FALHAR_ODOO) return resp({ error: { message: 'simulado' } });
        Object.assign(casaisFoto.get(args[0][0]), args[1]);
        return resp({ result: true });
      }
      if (method === 'fields_get') return resp({ result: { x_cor: { selection: ['Amarelo', 'Azul', 'Verde', 'Vermelho', 'Laranja', 'Rosa', 'Roxo'].map((c) => [c, c]) } } });
      if (method === 'search_read') {
        consultasOdoo.push({ model, dominio: args[0] });
        const arte = simularArte(model, args, JSON.parse(op.body).params.args[6] || {});
        if (arte) return resp({ result: arte });
        const nomes = {
          x_comunidade: ['Matriz', 'São José', 'Santa Luzia'],
          x_habilidades: ['Música', 'Cozinha', 'Fotografia'],
          x_pastoral: ['Catequese', 'Pastoral Familiar'],
          x_ejc_habilidade: ['Cantar', 'Tocar violão']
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
    if (u.startsWith('https://www.googleapis.com/drive/v3/files/') && u.includes('alt=media')) {
      fotos.push({ acao: 'download', url: u });
      return new Response(Buffer.from(lerOu(process.env.ARTE_FOTO), 'base64'), { status: 200, headers: { 'Content-Type': 'image/jpeg' } });
    }
    if (u.startsWith('https://www.googleapis.com/drive/v3/files/')) {
      fotos.push({ acao: op.method, url: u, body: op.body });
      return resp({});
    }
    return fetchReal(url, op);
  };
}

const tipos = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2' };

export function iniciar(porta = 3000) {
  const srv = http.createServer(async (req, res) => {
    const caminho = new URL(req.url, 'http://x').pathname;
    try {
      if (caminho.startsWith('/api/')) {
        const nome = caminho.slice(5).replace(/[^a-z_]/g, '');
        const mod = await import(join(raiz, 'api', nome + '.js'));
        return await mod.default(req, res);
      }
      const arq = join(raiz, 'public', caminho.endsWith('/') ? caminho + 'index.html' : caminho === '/ejc' ? '/ejc/index.html' : caminho);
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
