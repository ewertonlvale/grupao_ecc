// Validação dos dados recebidos e montagem do registro x_ficha_cadastral.
// Tudo que vem do navegador é tratado como não confiável.

export const MODELOS = {
  FICHA: 'x_ficha_cadastral',
  COMUNIDADE: 'x_comunidade',
  HABILIDADES: 'x_habilidades',
  PASTORAIS: 'x_pastoral'
};

export const TEMARIOS = ['1° Temário', '2° Temário', '3° Temário', '4° Temário'];
export const CIRCULO = ['Sim', 'Não'];

const MAX_FOTO_BASE64 = 3_000_000; // ~2,2 MB de JPEG; o navegador manda ~100 KB

export const texto = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
export const bool = (v) => v === true || v === 'true' || v === 'on' || v === 1;

export function dataIso(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const [a, m, d] = v.split('-').map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  if (a < 1900 || dt.getTime() > Date.now()) return null;
  return v;
}

export function telefone(v) {
  const t = texto(v, 20);
  if (!t) return '';
  const dig = t.replace(/\D/g, '');
  return dig.length === 10 || dig.length === 11 ? t : null;
}

export function ids(v) {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.map((x) => parseInt(x, 10)).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 200);
}

/** JPEG em base64, com ou sem o prefixo data:. */
export function validarFoto(v) {
  if (!v) return {};
  const b = String(v).replace(/^data:image\/\w+;base64,/, '');
  if (b.length > MAX_FOTO_BASE64) return { erro: 'A foto está grande demais.' };
  if (!b.startsWith('/9j/')) return { erro: 'A foto precisa estar em JPEG.' }; // FF D8 FF
  return { base64: b };
}

/**
 * Valida o corpo enviado pelo formulário.
 * @returns {{ erros: string[], dados?: object, fotoBase64?: string }}
 */
export function validarEntrada(body) {
  const erros = [];
  if (!body || typeof body !== 'object') return { erros: ['Requisição inválida.'] };

  const d = {};
  for (const p of ['marido', 'esposa']) {
    const quem = p === 'marido' ? 'do marido' : 'da esposa';
    d[`${p}_nome`] = texto(body[`${p}_nome`], 120);
    d[`${p}_nome_usual`] = texto(body[`${p}_nome_usual`], 60);
    d[`${p}_data_nascimento`] = dataIso(body[`${p}_data_nascimento`]);
    d[`${p}_telefone`] = telefone(body[`${p}_telefone`]);
    for (const s of ['batizado', 'primeira_eucaristia', 'crismado']) d[`${p}_${s}`] = bool(body[`${p}_${s}`]);

    if (!d[`${p}_nome`]) erros.push(`Nome completo ${quem} é obrigatório.`);
    if (!d[`${p}_nome_usual`]) erros.push(`Nome usual ${quem} é obrigatório.`);
    if (!d[`${p}_data_nascimento`]) erros.push(`Data de nascimento ${quem} inválida.`);
    if (d[`${p}_telefone`] === null) erros.push(`Telefone ${quem} inválido.`);
  }

  d.casamento_religioso = bool(body.casamento_religioso);
  d.data_casamento = null;
  if (d.casamento_religioso && body.data_casamento) {
    d.data_casamento = dataIso(body.data_casamento);
    if (!d.data_casamento) erros.push('Data do casamento inválida.');
  }

  d.rua = texto(body.rua, 150);
  d.numero = texto(body.numero, 20);
  d.bairro = texto(body.bairro, 80);
  d.referencia = texto(body.referencia, 200);
  if (!d.rua) erros.push('Rua é obrigatória.');
  if (!d.numero) erros.push('Número é obrigatório.');
  if (!d.bairro) erros.push('Bairro é obrigatório.');

  d.comunidade = parseInt(body.comunidade, 10);
  if (!Number.isInteger(d.comunidade) || d.comunidade <= 0) erros.push('Comunidade é obrigatória.');

  d.habilidades = ids(body.habilidades);
  d.atuacao_pastoral = ids(body.atuacao_pastoral);

  for (const n of [2, 3]) {
    d[`fez_etapa_${n}`] = bool(body[`fez_etapa_${n}`]);
    d[`encontro_${n}_etapa`] = d[`fez_etapa_${n}`] ? texto(body[`encontro_${n}_etapa`], 60) : '';
  }

  d.circulo_ativo = CIRCULO.includes(body.circulo_ativo) ? body.circulo_ativo : '';
  d.temario = TEMARIOS.includes(body.temario) ? body.temario : '';

  const foto = validarFoto(body.foto_base64);
  if (foto.erro) erros.push(foto.erro);
  const fotoBase64 = foto.base64 || '';

  return erros.length ? { erros } : { erros, dados: d, fotoBase64 };
}

/** "João & Maria", usando o nome usual quando houver (igual ao Apps Script). */
export function nomeCasal(d) {
  const primeiro = (s) => (s || '').trim().split(' ')[0];
  return `${primeiro(d.marido_nome_usual || d.marido_nome)} & ${primeiro(d.esposa_nome_usual || d.esposa_nome)}`;
}

/** Monta o registro com os mesmos campos x_studio_* que o Apps Script grava. */
export function montarRegistro(d, fotoBase64) {
  const r = { x_name: nomeCasal(d) };

  for (const p of ['marido', 'esposa']) {
    r[`x_studio_${p}_nome`] = d[`${p}_nome`];
    r[`x_studio_${p}_nome_usual`] = d[`${p}_nome_usual`];
    r[`x_studio_${p}_data_nascimento`] = d[`${p}_data_nascimento`];
    r[`x_studio_${p}_telefone`] = d[`${p}_telefone`] || '';
    r[`x_studio_${p}_batizado`] = d[`${p}_batizado`];
    r[`x_studio_${p}_primeira_eucaristia`] = d[`${p}_primeira_eucaristia`];
    r[`x_studio_${p}_crismado`] = d[`${p}_crismado`];
  }

  r.x_studio_casamento_religioso = d.casamento_religioso;
  r.x_studio_data_casamento = d.data_casamento || false;

  r.x_studio_rua = d.rua;
  r.x_studio_numero = d.numero;
  r.x_studio_bairro = d.bairro;
  r.x_studio_referencia = d.referencia;

  r.x_studio_fez_etapa_2 = d.fez_etapa_2;
  r.x_studio_fez_etapa_3 = d.fez_etapa_3;
  r.x_studio_encontro_2_etapa = d.encontro_2_etapa;
  r.x_studio_encontro_3_etapa = d.encontro_3_etapa;

  r.x_studio_comunidade = d.comunidade;
  if (d.circulo_ativo) r.x_studio_circulo_ativo = d.circulo_ativo;
  if (d.temario) r.x_studio_temario = d.temario;
  if (d.habilidades.length) r.x_studio_habilidades = [[6, 0, d.habilidades]];
  if (d.atuacao_pastoral.length) r.x_studio_atuacao_pastoral = [[6, 0, d.atuacao_pastoral]];
  if (fotoBase64) r.x_studio_foto = fotoBase64;

  return r;
}
