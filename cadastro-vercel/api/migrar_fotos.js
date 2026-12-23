// TEMPORÁRIO: copia as fotos do Drive para o Odoo (casal e ficha). Remover depois da migração.
// Só preenche quem tem link do Drive e ainda não tem foto no Odoo; nada é apagado no Drive.
import { odooExecute, odooSearchRead } from '../lib/odoo.js';
import { baixarArquivo } from '../lib/drive.js';
import { tipoImagem, idArquivoDrive } from '../lib/arte.js';
import { json } from '../lib/http.js';

const LIMITE = 600_000;

async function foto(arquivo) {
  let buf = await baixarArquivo(arquivo);
  const original = buf.length;
  if (!tipoImagem(buf) || original > LIMITE) {
    const r = await fetch(`https://drive.google.com/thumbnail?id=${arquivo}&sz=w1600`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('miniatura HTTP ' + r.status);
    buf = Buffer.from(await r.arrayBuffer());
  }
  if (!tipoImagem(buf)) throw new Error('não é imagem');
  return { buf, original };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, {});
  const feitos = [], falhas = [];
  let faltam = 0;
  for (const modelo of ['x_casal', 'x_ficha_cadastral']) {
    const lista = await odooSearchRead(modelo, ['x_studio_url_foto'], [['x_studio_url_foto', '!=', false], ['x_studio_foto', '=', false], '|', ['x_active', '=', true], ['x_active', '=', false]]);
    faltam += lista.length;
    for (const r of lista) {
      if (feitos.length + falhas.length >= 8) break;
      try {
        const { buf, original } = await foto(idArquivoDrive(r.x_studio_url_foto));
        await odooExecute(modelo, 'write', [[r.id], { x_studio_foto: buf.toString('base64') }]);
        feitos.push([modelo, r.id, original, buf.length]);
      } catch (e) {
        falhas.push([modelo, r.id, e.message]);
      }
    }
  }
  console.info('migrar_fotos', { feitos: feitos.length, falhas });
  return json(res, 200, { faltam: faltam - feitos.length, feitos, falhas }, { 'Cache-Control': 'no-store' });
}
export const config = { maxDuration: 60 };
