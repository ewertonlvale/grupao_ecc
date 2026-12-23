# Ficha cadastral do ECC (Vercel)

Formulário externo de atualização cadastral, em etapas, hospedado na Vercel.
Substitui o fluxo GitHub Pages → iframe do Apps Script → Odoo por:

```
Navegador ──► /api/opcoes   ──► Odoo (comunidades, habilidades, pastorais)
          └─► /api/cadastro ──► Odoo (x_ficha_cadastral, com a foto)

arte.html ──► /api/arte        ──► Odoo (aniversariantes pelo token, modelos de arte)
          └─► /api/arte_imagem ──► Odoo (fundo do modelo e foto)
```

Grava **os mesmos campos `x_studio_*`** que o Apps Script grava hoje, então nada muda no Odoo.

## Estrutura

```
cadastro-vercel/
├── public/            index.html, app.css, app.js, logo, favicon
├── api/
│   ├── opcoes.js      GET  → listas do Odoo (cache de 10 min na Vercel)
│   └── cadastro.js    POST → valida e cria a ficha com a foto
├── lib/               odoo.js, ficha.js (validação e mapeamento), http.js
└── scripts/           servidor-local.mjs e teste-local.mjs (Odoo simulado)
```

Sem dependências npm: só Node 20+ e `fetch`.

## Arte de aniversário (`arte.html`)

Página que monta a arte dos aniversariantes do dia: fundo fixo do modelo + foto do casal + nome.

1. No Odoo, em **ECC → Aniversários**, abra o aniversariante (ou marque vários na lista) e use
   **Ações → Gerar arte de aniversário**. A ação grava um token aleatório com validade de 30 min
   nos encontristas (`x_studio_token_arte` / `x_studio_token_arte_expira`) e abre
   `https://aniversario-comcristo.vercel.app/?t=TOKEN`.
2. A página busca em `/api/arte` os aniversariantes daquele token, o nome do cônjuge (pelo casal)
   e os modelos ativos de **ECC → Cadastro → Modelos de Arte** (`x_modelo_arte`).
   Jovens do EJC: o botão no app EJC cria pedidos temporários em `x_ejc_arte` (nome, token, validade e
   foto liberada). A API lê só esses pedidos, nunca a ficha do jovem; foto de menor só vem com autorização.
   Os modelos do EJC são exclusivos: só os com "Para" = Só jovem (EJC), que o ECC não vê.
3. As imagens vêm de `/api/arte_imagem`: o fundo e a foto saem do Odoo
   pelo servidor. Assim ficam no mesmo domínio e o navegador consegue gerar o PNG.
4. O usuário escolhe o modelo, ajusta a foto (arrastar e zoom) ou escolhe outra do aparelho,
   e baixa ou compartilha o PNG. Nada é gravado de volta no Odoo.

Sem token válido (ausente, errado ou com mais de 30 min), as duas rotas não devolvem nada.
O nome sai como "Nome **da** Esposa" / "Nome **do** Marido", sem o que estiver entre parênteses.

Cada modelo (`x_modelo_arte`) tem:
- **Para** (`x_publico`): todos, só marido ou só esposa — a página só oferece os modelos que servem
  para quem está na arte (mensagens como "nosso irmão" / "querida irmã").
- **Até 2 vagas de foto** (`x_foto_*` e `x_foto2_*`): o retângulo onde a foto é enquadrada e,
  opcionalmente, uma **máscara** PNG (`x_foto_mascara`) do tamanho da arte, com transparência fora
  da área visível da moldura. A máscara respeita molduras redondas/curvas e enfeites que passam
  por cima da foto. A foto da vaga 1 também preenche a vaga 2, até o usuário trocar.
- **Nome**: área, alinhamento (centro/esquerda), fonte, peso, itálico, maiúsculas, espaçamento
  entre letras (em), cor e tamanhos máximo/mínimo.

As fontes do nome (todas com licença livre OFL) ficam em `public/fonts/` e são declaradas em
`arte.css`. Para usar uma fonte nova num modelo, inclua o `.woff2` e o `@font-face` e acrescente
o nome na lista "Nome: fonte" do Odoo.

Para criar um modelo novo: exporte do Canva o fundo **sem nome e com a imagem de exemplo na
moldura**, cadastre em Modelos de Arte e ajuste as áreas da foto e do nome (px da imagem original).

## Variáveis de ambiente (Vercel › Settings › Environment Variables)

| Variável | Valor |
|---|---|
| `ODOO_URL` | `https://comcristo.odoo.com` |
| `ODOO_DATABASE` | `comcristo` |
| `ODOO_UID` | `6` |
| `ODOO_API_KEY` | chave da API do Odoo (a mesma das propriedades do Apps Script) |
| `ALLOWED_ORIGINS` | opcional: outros domínios que podem enviar a ficha, separados por vírgula |

Depois de mudar variáveis, faça um novo deploy (Deployments › ⋯ › Redeploy).

## Fotos

Ficam no Odoo, no campo `x_studio_foto` do casal e da ficha (EJC: `x_foto`), sem link público. Até 22/12/2026 iam para o
Google Drive; os arquivos antigos continuam lá e o link está em `x_studio_url_foto`, que não é mais usado.

## Rodar e testar localmente

```bash
cd cadastro-vercel
npm run teste                      # testes da API com o Odoo simulado
node scripts/servidor-local.mjs    # http://localhost:3000 com dados simulados
```

Arte local: `http://localhost:3000/arte.html?t=11111111-1111-4111-8111-111111111111`
(2 aniversariantes simulados). Para ver os fundos de verdade, rode com
`ARTE_FUNDOS=fundo1.jpg,fundo2.jpg ARTE_FOTO=foto.jpg node scripts/servidor-local.mjs`.

`http://localhost:3000/?demo` (ou qualquer deploy com `?demo`) mostra o formulário com
listas de exemplo e envio fictício, sem tocar no Odoo.

## Deploy

Projeto Vercel com **Root Directory = `cadastro-vercel`** e Framework Preset *Other*
(sem build). A pasta está no `.claspignore`, então o `clasp push` do Apps Script não a envia.

## O que mudou em relação ao formulário do Apps Script

- Em 7 etapas, com barra de progresso, revisão antes de enviar e botões "Editar" por seção.
- O rascunho fica salvo na aba (sobrevive a recarregar) e é apagado ao enviar.
- Erros do servidor agora aparecem para o casal. Antes, uma falha no Odoo mostrava
  "Cadastro enviado com sucesso" porque a resposta `{ success: false }` não era conferida.
- Comunidade passou a ser obrigatória (o rótulo já dizia isso, mas não era cobrada).
  Telefones continuam opcionais, mas precisam ter DDD + número quando preenchidos.
- A foto sobe junto com o envio da ficha, e não mais ao ser escolhida.
  Com isso não sobram fotos de quem desistiu no meio.
- Proteções: campo isca contra robôs, bloqueio de envio vindo de outros sites,
  validação de tamanho e formato de todos os campos no servidor.
