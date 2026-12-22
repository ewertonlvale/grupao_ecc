// Arte de aniversário: busca no Odoo quem gerou o link (pelo token) e os modelos.
//
// O botão "Gerar arte de aniversário" do Odoo grava um token aleatório (UUID) com
// validade de 30 min nos encontristas selecionados. Tudo aqui exige esse token:
// sem ele, ou depois de expirado, nada é devolvido.

import { odooSearchRead } from './odoo.js';
import { driveConfigurado, baixarArquivo } from './drive.js';

export const MODELOS_ARTE = {
  ENCONTRISTA: 'x_encontrista',
  MODELO: 'x_modelo_arte',
  PEDIDO_EJC: 'x_ejc_arte'
};

const TOKEN_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const CAMPOS_MODELO = [
  'x_name', 'x_descricao', 'x_sequence', 'x_largura', 'x_altura', 'x_max_pessoas', 'x_tem_foto',
  'x_foto_cx', 'x_foto_cy', 'x_foto_largura', 'x_foto_altura', 'x_foto_angulo',
  'x_nome_cx', 'x_nome_cy', 'x_nome_largura', 'x_nome_altura', 'x_nome_angulo',
  'x_nome_modo', 'x_nome_linhas', 'x_nome_fonte', 'x_nome_peso', 'x_nome_cor',
  'x_nome_tam_max', 'x_nome_tam_min',
  'x_publico', 'x_nome_alinhamento', 'x_nome_maiusculas', 'x_nome_italico', 'x_nome_espacamento',
  'x_foto2_cx', 'x_foto2_cy', 'x_foto2_largura', 'x_foto2_altura', 'x_foto2_angulo',
  'x_tem_mascara', 'x_tem_mascara2'
];

export function tokenValido(t) {
  return typeof t === 'string' && TOKEN_RE.test(t);
}

/** Data/hora no formato que o Odoo guarda (UTC, "AAAA-MM-DD HH:MM:SS"). */
export function agoraOdoo(d = new Date()) {
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

/** "Teófilo (Irland)" -> "Teófilo" */
export function limparNome(nome) {
  return String(nome || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
}

const id = (m2o) => (Array.isArray(m2o) ? m2o[0] : m2o) || null;

/** Encontristas que têm este token ainda válido. */
export async function encontristasDoToken(token) {
  if (!tokenValido(token)) return [];
  return odooSearchRead(
    MODELOS_ARTE.ENCONTRISTA,
    ['x_name', 'x_studio_tipo', 'x_studio_casal', 'x_studio_casal_foto', 'x_studio_company_id'],
    [['x_studio_token_arte', '=', token], ['x_studio_token_arte_expira', '>', agoraOdoo()]],
    { limit: 20 }
  );
}

/**
 * Jovens do EJC que têm este token ainda válido.
 * Vêm de um pedido temporário (x_ejc_arte) com só o nome e a foto liberada: o usuário
 * da API não acessa a ficha do jovem. O Odoo já retém a foto de menor sem autorização.
 */
export async function jovensDoToken(token) {
  if (!tokenValido(token)) return [];
  return odooSearchRead(
    MODELOS_ARTE.PEDIDO_EJC,
    ['x_name', 'x_tem_foto'],
    [['x_token', '=', token], ['x_expira', '>', agoraOdoo()]],
    { limit: 20 }
  );
}

function dominioModelos(encontristas) {
  const grupos = [...new Set(encontristas.map((e) => id(e.x_studio_company_id)).filter(Boolean))];
  return ['&', ['x_active', '=', true], '|', ['x_company_id', '=', false], ['x_company_id', 'in', grupos]];
}

function modeloParaPagina(m) {
  const n = (v, padrao = 0) => (typeof v === 'number' ? v : padrao);
  return {
    id: m.id,
    nome: m.x_name || 'Modelo',
    detalhe: m.x_descricao || '',
    largura: n(m.x_largura, 1080),
    altura: n(m.x_altura, 1080),
    max_pessoas: Math.max(1, n(m.x_max_pessoas, 1)),
    publico: ['marido', 'esposa', 'jovem'].includes(m.x_publico) ? m.x_publico : 'todos',
    // Vagas de foto. Cada uma tem o retângulo para enquadrar a foto e, se houver,
    // uma máscara (PNG) com o formato exato da área visível da moldura.
    fotos: !m.x_tem_foto ? [] : [
      { cx: n(m.x_foto_cx), cy: n(m.x_foto_cy), w: n(m.x_foto_largura), h: n(m.x_foto_altura), angulo: n(m.x_foto_angulo), mascara: Boolean(m.x_tem_mascara) },
      ...(n(m.x_foto2_largura) > 0
        ? [{ cx: n(m.x_foto2_cx), cy: n(m.x_foto2_cy), w: n(m.x_foto2_largura), h: n(m.x_foto2_altura), angulo: n(m.x_foto2_angulo), mascara: Boolean(m.x_tem_mascara2) }]
        : [])
    ],
    nome_area: {
      cx: n(m.x_nome_cx), cy: n(m.x_nome_cy), w: n(m.x_nome_largura), h: n(m.x_nome_altura), angulo: n(m.x_nome_angulo),
      modo: m.x_nome_modo === 'lista' ? 'lista' : 'quebra',
      linhas: Math.max(1, n(m.x_nome_linhas, 2)),
      fonte: m.x_nome_fonte || 'Poppins',
      peso: n(m.x_nome_peso, 600),
      cor: /^#[0-9a-f]{3,8}$/i.test(m.x_nome_cor || '') ? m.x_nome_cor : '#12487D',
      max: n(m.x_nome_tam_max, 48),
      min: n(m.x_nome_tam_min, 24),
      alinhamento: m.x_nome_alinhamento === 'left' ? 'left' : 'center',
      maiusculas: Boolean(m.x_nome_maiusculas),
      italico: Boolean(m.x_nome_italico),
      espacamento: n(m.x_nome_espacamento, 0)
    }
  };
}

/**
 * Tudo que a página precisa, ou null se o token não vale.
 * @returns {Promise<null | {aniversariantes: object[], modelos: object[]}>}
 */
export async function dadosDaArte(token) {
  const encontristas = await encontristasDoToken(token);
  if (!encontristas.length) return dadosDoJovem(token);

  const casais = [...new Set(encontristas.map((e) => id(e.x_studio_casal)).filter(Boolean))];
  const [membros, modelos] = await Promise.all([
    casais.length
      ? odooSearchRead(MODELOS_ARTE.ENCONTRISTA, ['x_name', 'x_studio_casal'], [['x_studio_casal', 'in', casais]], { limit: 200 })
      : [],
    odooSearchRead(MODELOS_ARTE.MODELO, CAMPOS_MODELO, dominioModelos(encontristas), { order: 'x_sequence asc, id asc', limit: 50 })
  ]);

  const aniversariantes = encontristas.map((e) => {
    const conjuge = membros.find((m) => id(m.x_studio_casal) === id(e.x_studio_casal) && m.id !== e.id);
    return {
      id: e.id,
      nome: limparNome(e.x_name),
      tipo: e.x_studio_tipo === 'ESPOSA' ? 'esposa' : 'marido',
      conjuge: conjuge ? limparNome(conjuge.x_name) : '',
      temFoto: Boolean(e.x_studio_casal_foto)
    };
  });

  return { movimento: 'ecc', aniversariantes, modelos: modelos.map(modeloParaPagina).filter((m) => m.publico !== 'jovem') };
}

async function dadosDoJovem(token) {
  const jovens = await jovensDoToken(token);
  if (!jovens.length) return null;
  const modelos = await odooSearchRead(MODELOS_ARTE.MODELO, CAMPOS_MODELO, dominioModelos([]), { order: 'x_sequence asc, id asc', limit: 50 });
  return {
    movimento: 'ejc',
    aniversariantes: jovens.map((j) => ({ id: j.id, nome: limparNome(j.x_name), tipo: 'jovem', conjuge: '', temFoto: Boolean(j.x_tem_foto) })),
    modelos: modelos.map(modeloParaPagina).filter((m) => m.publico === 'jovem')
  };
}

/** Descobre o tipo da imagem pelos primeiros bytes. */
export function tipoImagem(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length > 6 && buf.toString('ascii', 0, 3) === 'GIF') return 'image/gif';
  return null;
}

const CAMPO_IMAGEM = { fundo: 'x_fundo', mascara1: 'x_foto_mascara', mascara2: 'x_foto2_mascara' };

/** Imagem de um modelo: fundo ou máscara de foto (só para quem tem token válido). */
export async function imagemDoModelo(token, modeloId, qual = 'fundo') {
  const campo = CAMPO_IMAGEM[qual];
  if (!campo) return null;
  const encontristas = await encontristasDoToken(token);
  const ejc = !encontristas.length;
  if (ejc && !(await jovensDoToken(token)).length) return null;
  const achados = await odooSearchRead(
    MODELOS_ARTE.MODELO, [campo, 'x_publico'],
    ['&', ['id', '=', modeloId], ...dominioModelos(encontristas)],
    { limit: 1 }
  );
  if (!achados.length || !achados[0][campo]) return null;
  if ((achados[0].x_publico === 'jovem') !== ejc) return null; // modelos do EJC e do ECC não se misturam
  return Buffer.from(achados[0][campo], 'base64');
}

export const fundoDoModelo = (token, modeloId) => imagemDoModelo(token, modeloId, 'fundo');

/** ID do arquivo do Drive a partir dos links que o cadastro grava. */
export function idArquivoDrive(url) {
  const s = String(url || '');
  const m = s.match(/[?&]id=([\w-]{10,})/) || s.match(/\/d\/([\w-]{10,})/);
  return m ? m[1] : null;
}

/** Foto do jovem, guardada no próprio Odoo. */
async function fotoDoJovem(token, pedidoId) {
  if (!tokenValido(token)) return null;
  const achados = await odooSearchRead(
    MODELOS_ARTE.PEDIDO_EJC, ['x_foto'],
    [['id', '=', pedidoId], ['x_token', '=', token], ['x_expira', '>', agoraOdoo()]],
    { limit: 1 }
  );
  return achados[0]?.x_foto ? Buffer.from(achados[0].x_foto, 'base64') : null;
}

/** Foto do casal (Drive) ou do jovem (Odoo) de um dos aniversariantes do token. */
export async function fotoDoEncontrista(token, encontristaId) {
  const encontristas = await encontristasDoToken(token);
  if (!encontristas.length) return fotoDoJovem(token, encontristaId);
  const e = encontristas.find((x) => x.id === encontristaId);
  if (!e || !e.x_studio_casal_foto) return null;

  const arquivo = idArquivoDrive(e.x_studio_casal_foto);
  if (arquivo && driveConfigurado()) return baixarArquivo(arquivo);

  // Sem credenciais do Drive: usa o link público, pedindo uma versão maior.
  const url = arquivo ? `https://drive.google.com/thumbnail?id=${arquivo}&sz=w1600` : e.x_studio_casal_foto;
  if (!/^https:\/\//.test(url)) return null;
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('Foto: HTTP ' + r.status);
  return Buffer.from(await r.arrayBuffer());
}

