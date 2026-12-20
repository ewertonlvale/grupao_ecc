// Testes das funções com Odoo e Drive simulados: node scripts/teste-local.mjs
import assert from 'node:assert/strict';
import { iniciar, registros, fotos } from './servidor-local.mjs';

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
assert.equal(v.x_studio_url_foto, 'https://drive.google.com/thumbnail?id=arquivo1&sz=w800');
assert.match(fotos[0].meta.name, /^foto_ze_cida_\d{8}-\d{6}\.jpg$/);
assert.deepEqual(fotos[0].meta.parents, ['pasta123']);
assert.equal(fotos[1].acao, 'POST'); // permissão pública
console.log('ok  cadastro válido →', JSON.stringify(v).length, 'bytes enviados ao Odoo; foto', fotos[0].meta.name);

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

// Odoo falha → foto vai para a lixeira
process.env.FALHAR_ODOO = '1';
const nFotos = fotos.length;
r = await post(valido);
j = await r.json();
assert.equal(r.status, 502);
assert.equal(j.ok, false);
const lixo = fotos.slice(nFotos).find((f) => f.acao === 'PATCH');
assert.ok(lixo && JSON.parse(lixo.body).trashed === true);
delete process.env.FALHAR_ODOO;
console.log('ok  falha no Odoo manda a foto para a lixeira');

srv.close();
console.log('\nTodos os testes passaram.');
