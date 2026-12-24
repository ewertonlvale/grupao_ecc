// Testes das funções com Odoo simulado: node scripts/teste-local.mjs
import assert from 'node:assert/strict';
import { iniciar, registros, consultasOdoo, ARTE_TOKEN, ARTE_TOKEN_UM, ARTE_TOKEN_EJC } from './servidor-local.mjs';
import { idade } from '../lib/ficha_ejc.js';
import { limparNome, agoraOdoo } from '../lib/arte.js';

const srv = await iniciar(3999);
const base = 'http://localhost:3999';
const post = (body, headers = {}) => fetch(base + '/api/cadastro', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

const valido = {
  marido_nome: '  José   Carlos da Silva ', marido_nome_usual: 'Zé', marido_data_nascimento: '1975-03-10', marido_telefone: '(85) 98888-7777',
  marido_batizado: true, marido_primeira_eucaristia: true, marido_crismado: false,
  esposa_nome: 'Maria Aparecida Souza', esposa_nome_usual: 'Cida', esposa_data_nascimento: '1978-11-02', esposa_telefone: '',
  esposa_batizado: true, esposa_primeira_eucaristia: true, esposa_crismado: true,
  casamento_religioso: true, data_casamento: '2000-05-20',
  rua: 'Rua das Flores', numero: '123', bairro: 'Centro', referencia: 'Perto da praça', comunidade: '2',
  habilidades: ['1', '3', 'x', '3'], atuacao_pastoral: ['2'],
  fez_etapa_2: true, encontro_2_etapa: '23º Encontro', fez_etapa_3: false, encontro_3_etapa: 'não deve ir',
  circulo_ativo: 'Sim', temario: '2° Temário', website: '',
  foto_base64: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64')
};

// opções
let r = await fetch(base + '/api/opcoes');
let j = await r.json();
assert.equal(r.status, 200);
assert.equal(j.comunidades.length, 3);
assert.deepEqual(j.habilidades[0], { id: 1, nome: 'Música' });
assert.match(r.headers.get('cache-control'), /s-maxage/);

// cadastro válido com foto
r = await post(valido);
j = await r.json();
assert.equal(r.status, 200, JSON.stringify(j));
assert.equal(j.ok, true);
assert.equal(j.casal, 'Zé & Cida');
const v = registros.at(-1).valores;
assert.equal(registros.at(-1).model, 'x_ficha_cadastral');
assert.equal(v.x_name, 'Zé & Cida');
assert.equal(v.x_studio_marido_nome, 'José Carlos da Silva');
assert.equal(v.x_studio_data_casamento, '2000-05-20');
assert.equal(v.x_studio_comunidade, 2);
assert.deepEqual(v.x_studio_habilidades, [[6, 0, [1, 3]]]);
assert.equal(v.x_studio_encontro_3_etapa, '');
assert.equal(v.x_studio_esposa_telefone, '');
assert.equal(v.x_studio_foto, valido.foto_base64, 'a foto fica no Odoo');
assert.equal(v.x_studio_url_foto, undefined);
console.log('ok  cadastro válido →', JSON.stringify(v).length, 'bytes enviados ao Odoo');

// validação
r = await post({ ...valido, marido_nome: '', esposa_data_nascimento: '1978-02-30', marido_telefone: '123', rua: ' ', comunidade: '' });
j = await r.json();
assert.equal(r.status, 422);
console.log('ok  validação →', j.erros.join(' | '));

// data futura e foto não-JPEG
r = await post({ ...valido, marido_data_nascimento: '2999-01-01', foto_base64: Buffer.from('GIF89a').toString('base64') });
assert.equal(r.status, 422);
console.log('ok  rejeita data futura e foto não-JPEG →', (await r.json()).erros.join(' | '));

// honeypot
const antes = registros.length;
r = await post({ ...valido, website: 'spam.com' });
assert.equal(r.status, 200);
assert.equal(registros.length, antes);
console.log('ok  isca de robô ignora o envio');

// outra origem
r = await post(valido, { Origin: 'https://site-malicioso.com' });
assert.equal(r.status, 403);
console.log('ok  bloqueia outra origem');

// método errado / JSON quebrado
assert.equal((await fetch(base + '/api/cadastro')).status, 405);
r = await fetch(base + '/api/cadastro', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{quebrado' });
assert.equal(r.status, 400);
console.log('ok  405 e 400');

// Odoo falha
process.env.FALHAR_ODOO = '1';
r = await post(valido);
assert.equal(r.status, 502);
assert.equal((await r.json()).ok, false);
delete process.env.FALHAR_ODOO;
console.log('ok  falha no Odoo avisa e não perde o formulário');

// ---------- arte de aniversário ----------
assert.equal(limparNome('Teófilo  (Irland) '), 'Teófilo');
assert.match(agoraOdoo(new Date('2026-12-21T13:04:05Z')), /^2026-12-21 13:04:05$/);

r = await fetch(base + '/api/arte?t=' + ARTE_TOKEN);
j = await r.json();
assert.equal(r.status, 200, JSON.stringify(j));
assert.equal(r.headers.get('cache-control'), 'no-store');
assert.deepEqual(j.aniversariantes.map((a) => [a.nome, a.tipo, a.conjuge, a.temFoto]),
  [['João Batista', 'marido', 'Marcela', true], ['Bernardina', 'esposa', 'Adão', false]]);
assert.equal(j.modelos.length, 2);
assert.deepEqual(j.modelos[0].fotos, [{ cx: 250.5, cy: 507.8, w: 460, h: 526, angulo: -6.59, mascara: false }]);
assert.deepEqual(j.modelos[1].fotos, []);
assert.equal(j.modelos[0].publico, 'todos');
assert.equal(j.modelos[0].nome_area.alinhamento, 'center');
assert.equal(j.modelos[1].nome_area.modo, 'lista');
const consultaToken = consultasOdoo.find((c) => c.model === 'x_encontrista' && JSON.stringify(c.dominio).includes('x_studio_token_arte'));
assert.ok(consultaToken.dominio.some((t) => t[0] === 'x_studio_token_arte_expira' && t[1] === '>'), 'confere a validade');
console.log('ok  arte: dados pelo token (nomes limpos, cônjuge, modelos)');

for (const t of ['', 'abc', '33333333-3333-4333-8333-333333333333']) {
  r = await fetch(base + '/api/arte?t=' + t);
  assert.equal(r.status, 401);
}
r = await fetch(base + '/api/arte_imagem?t=33333333-3333-4333-8333-333333333333&modelo=1');
assert.equal(r.status, 404);
console.log('ok  arte: token inválido ou expirado não devolve nada');

r = await fetch(base + `/api/arte_imagem?t=${ARTE_TOKEN}&modelo=2`);
assert.equal(r.status, 200);
assert.equal(r.headers.get('content-type'), 'image/jpeg');
r = await fetch(base + `/api/arte_imagem?t=${ARTE_TOKEN}&modelo=1&mascara=1`);
assert.equal(r.status, 404, 'modelo sem máscara');
r = await fetch(base + `/api/arte_imagem?t=${ARTE_TOKEN}&foto=11`);
assert.equal(r.status, 200);
r = await fetch(base + `/api/arte_imagem?t=${ARTE_TOKEN}&foto=21`);
assert.equal(r.status, 404, 'casal sem foto');
r = await fetch(base + `/api/arte_imagem?t=${ARTE_TOKEN_UM}&foto=11`);
assert.equal(r.status, 404, 'foto de outra pessoa que não está no token');
console.log('ok  arte: imagens só para quem está no token');

r = await fetch(base + '/api/arte?t=' + ARTE_TOKEN_EJC);
j = await r.json();
assert.equal(r.status, 200, JSON.stringify(j));
assert.equal(j.movimento, 'ejc');
assert.deepEqual(j.aniversariantes, [
  { id: 71, nome: 'Ana', tipo: 'jovem', conjuge: '', temFoto: true, pedeAutorizacao: true },
  { id: 72, nome: 'Pedro', tipo: 'jovem', conjuge: '', temFoto: false, pedeAutorizacao: false }
]);
assert.deepEqual(j.modelos.map((m) => m.id), [3], 'só modelos exclusivos do EJC');
const consultaEjc = consultasOdoo.find((c) => c.model === 'x_ejc_arte');
assert.ok(consultaEjc.dominio.some((d) => d[0] === 'x_expira' && d[1] === '>'), 'confere a validade');
for (const [q, status] of [['modelo=3', 200], ['modelo=2', 404], ['foto=71', 200], ['foto=72', 404], ['foto=11', 404]]) {
  r = await fetch(base + `/api/arte_imagem?t=${ARTE_TOKEN_EJC}&${q}`);
  assert.equal(r.status, status, q);
}
r = await fetch(base + `/api/arte_imagem?t=${ARTE_TOKEN}&foto=71`);
assert.equal(r.status, 404, 'token do ECC não abre foto do EJC');
r = await fetch(base + `/api/arte_imagem?t=${ARTE_TOKEN}&modelo=3`);
assert.equal(r.status, 404, 'token do ECC não abre modelo do EJC');
r = await fetch(base + '/api/arte?t=' + ARTE_TOKEN);
assert.ok((await r.json()).modelos.every((m) => m.id !== 3), 'ECC não vê modelo do EJC');
console.log('ok  arte: jovens do EJC (nome, foto liberada, separado do ECC)');

// ---------- ficha do jovem (EJC) ----------
const postEjc = (body) => fetch(base + '/api/cadastro_ejc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const jovem = { nome: ' Ana  Souza ', nome_usual: 'Aninha', data_nascimento: '2000-01-15', telefone: '(86) 98888-7777', profissao: 'Estudante', batizado: true, rua: 'Rua A', numero: '10', bairro: 'Centro', comunidade: '2', habilidades: ['1'], encontro_numero: '14º', pastorais: ['2', 'x'], cor: 'Roxo', pais_ecc: true, website: '', foto_base64: valido.foto_base64 };
assert.equal(idade('2008-12-23', '2026-12-22'), 17);
assert.equal(idade('2008-12-22', '2026-12-22'), 18);
r = await fetch(base + '/api/opcoes_ejc');
assert.deepEqual((await r.json()).habilidades, [{ id: 1, nome: 'Cantar' }, { id: 2, nome: 'Tocar violão' }]);
assert.deepEqual(consultasOdoo.filter((c) => c.model === 'x_pastoral').map((c) => c.dominio), [[['x_studio_company_id', '!=', 10]], [['x_studio_company_id', '=', 10]]], 'cada formulário com as suas pastorais');
let nf;
r = await postEjc(jovem);
assert.equal(r.status, 200);
let e = registros.at(-1);
assert.equal(e.model, 'x_ejc_ficha');
assert.equal(e.valores.x_name, 'Ana Souza');
assert.equal(e.valores.x_encontro_numero, 14);
assert.equal(e.valores.x_comunidade, 2);
assert.deepEqual(e.valores.x_pastorais, [[6, 0, [2]]]);
assert.equal(e.valores.x_cor, 'Roxo');
r = await postEjc({ ...jovem, comunidade: 'nenhuma', habilidades: ['nenhuma'], pastorais: ['nenhuma'] });
assert.equal(r.status, 200);
assert.deepEqual([registros.at(-1).valores.x_comunidade, registros.at(-1).valores.x_habilidades, registros.at(-1).valores.x_pastorais], [false, undefined, undefined]);
assert.equal((await (await postEjc({ ...jovem, comunidade: '', habilidades: [], pastorais: undefined })).json()).erros.length, 3, 'sem resposta não passa');
assert.equal((await postEjc({ ...jovem, encontro_numero: '' })).status, 422, 'encontro é obrigatório');
assert.deepEqual((await (await postEjc({ ...jovem, foto_base64: '' })).json()).erros, ['A foto é obrigatória.']);
assert.equal(e.valores.x_foto, valido.foto_base64);
assert.equal(e.valores.x_responsavel_nome, false);
const novo = { ...jovem, data_nascimento: '2012-05-01' };
r = await postEjc(novo);
assert.equal(r.status, 422);
assert.equal((await r.json()).erros.length, 1, 'menor exige mãe, pai ou responsável');
assert.equal((await postEjc({ ...novo, mae_nome: 'Maria' })).status, 422, 'só o nome não basta');
for (const q of ['mae', 'pai', 'responsavel']) {
  r = await postEjc({ ...novo, [q + '_nome']: 'Maria', [q + '_telefone']: '(86) 97777-6666' });
  assert.equal(r.status, 200, q);
  e = registros.at(-1).valores;
  assert.equal(e['x_' + q + '_nome'], 'Maria');
  assert.equal(e.x_foto, valido.foto_base64);
  assert.deepEqual([e.x_autoriza_dados, e.x_autoriza_foto, e.x_autorizacao_data], [undefined, undefined, undefined], 'autorização é marcada no Odoo');
}
await postEjc({ ...jovem, latitude: '-5.0891234', longitude: '-42.8019876' });
assert.deepEqual([registros.at(-1).valores.x_latitude, registros.at(-1).valores.x_longitude], [-5.089123, -42.801988]);
for (const [a, b] of [['', ''], ['-5.08', ''], ['999', '-42'], ['0', '0'], ['x', 'y']]) {
  r = await postEjc({ ...jovem, latitude: a, longitude: b });
  assert.equal(r.status, 200, 'localização ruim não impede a ficha');
  assert.equal(registros.at(-1).valores.x_latitude, undefined);
}
nf = registros.length;
await postEjc({ ...jovem, website: 'x' });
assert.equal(registros.length, nf);
console.log('ok  EJC: ficha do jovem, responsável e foto de menor');

// ---------- Odoo ocupado (429) ----------
process.env.RECUSAR = '2';
const quantos = registros.length;
assert.equal((await postEjc(jovem)).status, 200);
assert.equal(registros.length, quantos + 1, 'repete sem duplicar');
process.env.RECUSAR = '5';
assert.equal((await fetch(base + '/api/opcoes_ejc')).status, 200);
console.log('ok  Odoo ocupado: tenta de novo');

srv.close();
console.log('\nTodos os testes passaram.');
