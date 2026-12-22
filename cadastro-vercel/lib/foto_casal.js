// Leva ao Google Drive a foto colocada no Odoo, na ficha do casal ("Trocar foto").
// O Odoo avisa /api/foto_casal quando x_studio_foto é preenchido. Aqui a foto vai
// para a pasta do Drive, o link é gravado no casal e o campo temporário é limpo.

import { odooExecute, odooSearchRead } from './odoo.js';
import { enviarFoto, lixeiraFoto, nomeArquivoFoto } from './drive.js';
import { tipoImagem } from './arte.js';

const MODELO = 'x_casal';
const PENDENTE = ['x_studio_foto', '!=', false];
const POR_VEZ = 5;

export function tipoFoto(buf) {
  const tipo = tipoImagem(buf);
  if (tipo) return tipo;
  // HEIC/HEIF (iPhone)
  if (buf.length > 12 && buf.toString('ascii', 4, 8) === 'ftyp' && /^(hei|hev|mif|msf)/.test(buf.toString('ascii', 8, 12))) return 'image/heic';
  return null;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function moverUma(casalId) {
  const [casal] = await odooSearchRead(MODELO, ['x_name', 'x_studio_foto'], [['id', '=', casalId], PENDENTE], { limit: 1 });
  if (!casal) return 'sem_foto';

  const buf = Buffer.from(casal.x_studio_foto, 'base64');
  const tipo = tipoFoto(buf);
  if (!tipo) {
    // Não é imagem: libera o campo para a pessoa tentar de novo.
    await odooExecute(MODELO, 'write', [[casalId], { x_studio_foto: false }]);
    console.warn('foto_casal: arquivo não é imagem', { casalId, bytes: buf.length });
    return 'invalida';
  }

  const foto = await enviarFoto(buf, nomeArquivoFoto(casal.x_name), tipo);
  try {
    await odooExecute(MODELO, 'write', [[casalId], { x_studio_url_foto: foto.url, x_studio_foto: false }]);
  } catch (e) {
    await lixeiraFoto(foto.fileId).catch(() => console.error('foto_casal: FOTO ÓRFÃ no Drive', foto.fileId));
    throw e;
  }
  console.info('foto_casal: foto movida', { casalId, fileId: foto.fileId, tipo, bytes: buf.length });
  return 'movida';
}

/**
 * Move a foto do casal avisado e aproveita para levar outras que tenham ficado paradas.
 * @param {number} avisado id do casal que veio no aviso do Odoo (0 = só as paradas)
 */
export async function moverFotosPendentes(avisado = 0, intervalo = 1500) {
  const total = { movida: 0, invalida: 0, sem_foto: 0, falha: 0 };
  const tentar = async (id) => {
    try {
      const r = await moverUma(id);
      total[r]++;
      return r;
    } catch (e) {
      total.falha++;
      console.error('foto_casal: falha', { casalId: id, erro: e.message });
      return 'falha';
    }
  };

  if (avisado) {
    // O aviso pode chegar um instante antes de o Odoo terminar de gravar.
    for (let i = 0; i < 4; i++) {
      if (i) { total.sem_foto--; await espera(intervalo); }
      if ((await tentar(avisado)) !== 'sem_foto') break;
    }
  }
  const outras = await odooSearchRead(MODELO, ['id'], [PENDENTE, ['id', '!=', avisado]], { limit: POR_VEZ });
  for (const { id } of outras) await tentar(id);
  return total;
}
