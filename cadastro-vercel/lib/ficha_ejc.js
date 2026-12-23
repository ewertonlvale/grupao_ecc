// Validação e montagem da ficha do jovem (x_ejc_ficha). Tudo que vem do navegador é tratado como não confiável.
import { texto, bool, dataIso, telefone, ids, validarFoto } from './ficha.js';

export const MODELOS_EJC = { FICHA: 'x_ejc_ficha', HABILIDADES: 'x_ejc_habilidade' };

// O cadastro de pastorais (x_pastoral) é um só no Odoo, separado pela empresa.
const NENHUMA = 'nenhuma';
export const EMPRESA_EJC = Number(process.env.ODOO_EMPRESA_EJC) || 10;

/** Data de hoje em Teresina (UTC-3), "AAAA-MM-DD". */
export const hojeLocal = (agora = new Date()) => new Date(agora.getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10);

export function idade(nascimento, hoje = hojeLocal()) {
  const [a, m, d] = nascimento.split('-').map(Number);
  const [A, M, D] = hoje.split('-').map(Number);
  return A - a - (M < m || (M === m && D < d) ? 1 : 0);
}

export function validarJovem(body) {
  const erros = [];
  if (!body || typeof body !== 'object') return { erros: ['Requisição inválida.'] };
  const d = {
    nome: texto(body.nome, 120), nome_usual: texto(body.nome_usual, 60), profissao: texto(body.profissao, 80),
    rua: texto(body.rua, 150), numero: texto(body.numero, 20), bairro: texto(body.bairro, 80), referencia: texto(body.referencia, 200),
    mae_nome: texto(body.mae_nome, 120), pai_nome: texto(body.pai_nome, 120),
    data_nascimento: dataIso(body.data_nascimento),
    telefone: telefone(body.telefone), mae_telefone: telefone(body.mae_telefone), pai_telefone: telefone(body.pai_telefone),
    batizado: bool(body.batizado), eucaristia: bool(body.eucaristia), crismado: bool(body.crismado), pais_ecc: bool(body.pais_ecc), cor: texto(body.cor, 20),
    habilidades: ids(body.habilidades), pastorais: ids(body.pastorais), comunidade: body.comunidade === NENHUMA ? 0 : parseInt(body.comunidade, 10)
  };
  if (!d.nome) erros.push('Nome completo é obrigatório.');
  if (!d.nome_usual) erros.push('Diga como gosta de ser chamado(a).');
  if (!d.data_nascimento) erros.push('Data de nascimento inválida.');
  if (d.telefone === null) erros.push('Celular inválido.');
  if (d.mae_telefone === null) erros.push('Celular da mãe inválido.');
  if (d.pai_telefone === null) erros.push('Celular do pai inválido.');
  if (!d.rua) erros.push('Rua é obrigatória.');
  if (!d.numero) erros.push('Número é obrigatório.');
  if (!d.bairro) erros.push('Bairro é obrigatório.');
  if (!Number.isInteger(d.comunidade) || d.comunidade < 0) erros.push('Comunidade é obrigatória.');
  // "Nenhuma" conta como resposta e chega vazia ao Odoo.
  const respondeu = (v) => Array.isArray(v) && (v.includes(NENHUMA) || ids(v).length > 0);
  if (!respondeu(body.habilidades)) erros.push('Marque suas habilidades ou "Nenhuma opção".');
  if (!respondeu(body.pastorais)) erros.push('Marque suas pastorais ou "Nenhuma pastoral".');

  const n = parseInt(String(body.encontro_numero ?? '').replace(/\D/g, ''), 10);
  d.encontro_numero = n > 0 && n < 1000 ? n : 0;
  if (!d.encontro_numero) erros.push('Informe o número do encontro que você fez.');

  d.menor = Boolean(d.data_nascimento) && idade(d.data_nascimento) < 18;
  if (d.menor) {
    d.responsavel_nome = texto(body.responsavel_nome, 120);
    d.responsavel_telefone = telefone(body.responsavel_telefone);
    d.autoriza_foto = bool(body.autoriza_foto);
    if (!d.responsavel_nome) erros.push('Nome do responsável é obrigatório para menores de 18 anos.');
    if (!d.responsavel_telefone) erros.push('Celular do responsável inválido.');
    if (!bool(body.autoriza_dados)) erros.push('O responsável precisa autorizar o uso dos dados.');
  }

  // Foto de menor só entra com a autorização do responsável, mesmo que o navegador mande.
  const foto = d.menor && !d.autoriza_foto ? {} : validarFoto(body.foto_base64);
  if (foto.erro) erros.push(foto.erro);
  return erros.length ? { erros } : { erros, dados: d, fotoBase64: foto.base64 || '' };
}

export function montarFicha(d, fotoBase64, hoje = hojeLocal()) {
  const r = { x_name: d.nome };
  for (const c of ['nome_usual', 'data_nascimento', 'telefone', 'profissao', 'rua', 'numero', 'bairro', 'referencia', 'mae_nome', 'mae_telefone', 'pai_nome', 'pai_telefone', 'batizado', 'eucaristia', 'crismado', 'pais_ecc', 'comunidade', 'cor']) r['x_' + c] = d[c] || false;
  r.x_encontro_numero = d.encontro_numero;
  if (d.habilidades.length) r.x_habilidades = [[6, 0, d.habilidades]];
  if (d.pastorais.length) r.x_pastorais = [[6, 0, d.pastorais]];
  if (d.menor) Object.assign(r, { x_responsavel_nome: d.responsavel_nome, x_responsavel_telefone: d.responsavel_telefone, x_autoriza_dados: true, x_autoriza_foto: d.autoriza_foto, x_autorizacao_data: hoje });
  if (fotoBase64) r.x_foto = fotoBase64; // fica no Odoo, sem link público
  return r;
}
