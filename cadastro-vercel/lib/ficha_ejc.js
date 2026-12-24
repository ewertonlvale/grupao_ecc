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

/** Latitude e longitude só valem juntas e dentro do Brasil; fora disso, a ficha segue sem localização. */
export function localizacao(lat, lng) {
  const a = Number.parseFloat(lat), b = Number.parseFloat(lng);
  const ok = Number.isFinite(a) && Number.isFinite(b) && a > -34 && a < 6 && b > -74 && b < -28;
  return ok ? { latitude: Number(a.toFixed(6)), longitude: Number(b.toFixed(6)) } : { latitude: 0, longitude: 0 };
}

export function validarJovem(body) {
  const erros = [];
  if (!body || typeof body !== 'object') return { erros: ['Requisição inválida.'] };
  const d = {
    nome: texto(body.nome, 120), nome_usual: texto(body.nome_usual, 60), profissao: texto(body.profissao, 80),
    rua: texto(body.rua, 150), numero: texto(body.numero, 20), bairro: texto(body.bairro, 80), referencia: texto(body.referencia, 200),
    mae_nome: texto(body.mae_nome, 120), pai_nome: texto(body.pai_nome, 120), responsavel_nome: texto(body.responsavel_nome, 120),
    data_nascimento: dataIso(body.data_nascimento),
    telefone: telefone(body.telefone), mae_telefone: telefone(body.mae_telefone), pai_telefone: telefone(body.pai_telefone), responsavel_telefone: telefone(body.responsavel_telefone),
    batizado: bool(body.batizado), eucaristia: bool(body.eucaristia), crismado: bool(body.crismado), pais_ecc: bool(body.pais_ecc), cor: texto(body.cor, 20),
    habilidades: ids(body.habilidades), pastorais: ids(body.pastorais), comunidade: body.comunidade === NENHUMA ? 0 : parseInt(body.comunidade, 10)
  };
  Object.assign(d, localizacao(body.latitude, body.longitude));
  if (!d.nome) erros.push('Nome completo é obrigatório.');
  if (!d.nome_usual) erros.push('Diga como gosta de ser chamado(a).');
  if (!d.data_nascimento) erros.push('Data de nascimento inválida.');
  if (d.telefone === null) erros.push('Celular inválido.');
  if (d.mae_telefone === null) erros.push('Celular da mãe inválido.');
  if (d.pai_telefone === null) erros.push('Celular do pai inválido.');
  if (d.responsavel_telefone === null) erros.push('Celular do responsável inválido.');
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

  // O formulário não colhe autorização do responsável: quem preenche é o jovem, e isso não prova nada (decisão do Ewerton, 23/12/2026).
  // A autorização da foto é marcada pelo EJC no cadastro do jovem; sem ela, a arte de aniversário não usa a foto do menor.
  const menor = Boolean(d.data_nascimento) && idade(d.data_nascimento) < 18;
  const contato = ['mae', 'pai', 'responsavel'].some((q) => d[q + '_nome'] && d[q + '_telefone']);
  if (menor && !contato) erros.push('Informe o nome e o celular da mãe, do pai ou de outro responsável.');

  const foto = validarFoto(body.foto_base64);
  if (foto.erro) erros.push(foto.erro);
  else if (!foto.base64) erros.push('A foto é obrigatória.'); // decisão do Ewerton, 24/12/2026
  return erros.length ? { erros } : { erros, dados: d, fotoBase64: foto.base64 || '' };
}

export function montarFicha(d, fotoBase64) {
  const r = { x_name: d.nome };
  for (const c of ['nome_usual', 'data_nascimento', 'telefone', 'profissao', 'rua', 'numero', 'bairro', 'referencia', 'mae_nome', 'mae_telefone', 'pai_nome', 'pai_telefone', 'responsavel_nome', 'responsavel_telefone', 'batizado', 'eucaristia', 'crismado', 'pais_ecc', 'comunidade', 'cor']) r['x_' + c] = d[c] || false;
  r.x_encontro_numero = d.encontro_numero;
  if (d.latitude) Object.assign(r, { x_latitude: d.latitude, x_longitude: d.longitude });
  if (d.habilidades.length) r.x_habilidades = [[6, 0, d.habilidades]];
  if (d.pastorais.length) r.x_pastorais = [[6, 0, d.pastorais]];
  if (fotoBase64) r.x_foto = fotoBase64; // fica no Odoo, sem link público
  return r;
}
