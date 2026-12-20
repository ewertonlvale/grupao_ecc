// POST /api/cadastro → valida, envia a foto ao Drive e cria a ficha no Odoo.
//
// Ordem: foto primeiro (o link vai no registro); se o Odoo falhar,
// a foto vai para a lixeira para não ficar órfã na pasta.

import { odooCreate } from '../lib/odoo.js';
import { driveConfigurado, enviarFoto, lixeiraFoto, nomeArquivoFoto } from '../lib/drive.js';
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
  let foto = null;
  let avisoFoto = '';

  if (fotoBase64) {
    if (!driveConfigurado()) {
      avisoFoto = 'A foto não foi salva (Drive não configurado).';
      console.warn('cadastro: foto recebida mas Drive não está configurado');
    } else {
      try {
        foto = await enviarFoto(Buffer.from(fotoBase64, 'base64'), nomeArquivoFoto(casal));
      } catch (e) {
        // Não impede o cadastro: a ficha é mais importante que a foto.
        console.error('cadastro: falha no upload da foto', { casal, erro: e.message });
        avisoFoto = 'A ficha foi salva, mas a foto não pôde ser enviada.';
      }
    }
  }

  try {
    const id = await odooCreate(MODELOS.FICHA, montarRegistro(dados, foto?.url));
    console.info('cadastro: ficha criada', { id, casal, fotoFileId: foto?.fileId || null });
    return json(res, 200, { ok: true, id, casal, aviso: avisoFoto || undefined });
  } catch (e) {
    console.error('cadastro: falha ao criar ficha no Odoo', { casal, erro: e.message });
    if (foto) {
      try {
        await lixeiraFoto(foto.fileId);
      } catch (e2) {
        console.error('cadastro: FOTO ÓRFÃ no Drive', { fileId: foto.fileId, erro: e2.message });
      }
    }
    return json(res, 502, {
      ok: false,
      erro: 'Não conseguimos salvar a ficha agora. Seus dados continuam no formulário; tente enviar de novo em instantes.'
    });
  }
}
