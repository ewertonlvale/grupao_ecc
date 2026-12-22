# Ficha cadastral do ECC (Vercel)

Formulário externo de atualização cadastral, em etapas, hospedado na Vercel.
Substitui o fluxo GitHub Pages → iframe do Apps Script → Odoo por:

```
Navegador ──► /api/opcoes   ──► Odoo (comunidades, habilidades, pastorais)
          └─► /api/cadastro ──► Google Drive (foto) ──► Odoo (x_ficha_cadastral)

arte.html ──► /api/arte        ──► Odoo (aniversariantes pelo token, modelos de arte)
          └─► /api/arte_imagem ──► Odoo (fundo do modelo) / Google Drive (foto do casal)
```

Grava **os mesmos campos `x_studio_*`** que o Apps Script grava hoje, então nada muda no Odoo.

## Estrutura

```
cadastro-vercel/
├── public/            index.html, app.css, app.js, logo, favicon
├── api/
│   ├── opcoes.js      GET  → listas do Odoo (cache de 10 min na Vercel)
│   └── cadastro.js    POST → valida, envia foto, cria a ficha
├── lib/               odoo.js, drive.js, ficha.js (validação e mapeamento), http.js
└── scripts/           servidor-local.mjs e teste-local.mjs (Odoo/Drive simulados)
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
3. As imagens vêm de `/api/arte_imagem`: o fundo sai do Odoo e a foto do casal é baixada do Drive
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
| `DRIVE_PASTA_ID` | ID da pasta de fotos (o mesmo do Apps Script) |
| `GOOGLE_CLIENT_ID` | ID do cliente OAuth (passo abaixo) |
| `GOOGLE_CLIENT_SECRET` | segredo do cliente OAuth |
| `GOOGLE_REFRESH_TOKEN` | refresh token da conta dona da pasta |
| `ALLOWED_ORIGINS` | opcional: outros domínios que podem enviar a ficha, separados por vírgula |

Sem as variáveis `GOOGLE_*` o formulário funciona e salva a ficha, só que sem foto
(o casal vê um aviso).

Depois de mudar variáveis, faça um novo deploy (Deployments › ⋯ › Redeploy).

## Foto no Google Drive: como gerar o refresh token (uma vez)

Conta de serviço não funciona para pastas do "Meu Drive" (desde 2025 elas não têm
cota de armazenamento). Por isso o upload usa a própria conta Google dona da pasta.

1. No [Google Cloud Console](https://console.cloud.google.com/), use o mesmo projeto do Apps Script
   (ou crie um). Em **APIs e serviços › Biblioteca**, ative a **Google Drive API**.
2. Em **Tela de consentimento OAuth**: tipo *Externo*, preencha nome e e-mail.
   Depois clique em **Publicar aplicativo** (status *Em produção*).
   ⚠️ Se ficar em *Teste*, o refresh token expira em 7 dias e as fotos param de subir.
3. Em **Credenciais › Criar credenciais › ID do cliente OAuth**, tipo *Aplicativo da Web*.
   Em *URIs de redirecionamento autorizados*, adicione `https://developers.google.com/oauthplayground`.
   Guarde o ID e o segredo.
4. Abra o [OAuth Playground](https://developers.google.com/oauthplayground):
   - ⚙️ (canto superior direito) › marque *Use your own OAuth credentials* › cole ID e segredo.
   - No campo de escopo, digite `https://www.googleapis.com/auth/drive` › **Authorize APIs**.
   - Entre com a conta **dona da pasta de fotos**. O Google vai avisar que o app não foi
     verificado: clique em *Avançado › Acessar* (é o seu próprio app).
   - **Exchange authorization code for tokens** › copie o *Refresh token*.
5. Cadastre `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `GOOGLE_REFRESH_TOKEN` na Vercel.

O nome do arquivo fica `foto_ze_cida_20261220-152233.jpg` (casal + data e hora), então
fotos de casais com o mesmo apelido não se sobrescrevem. Se o Odoo falhar depois do
upload, a foto vai para a lixeira.

## Rodar e testar localmente

```bash
cd cadastro-vercel
npm run teste                      # testes da API com Odoo e Drive simulados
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

## Troca de foto pela ficha do casal (Odoo)

Ao preencher "Trocar foto" / "Adicionar foto" no casal, a automação do Odoo "ECC - Casal: enviar foto ao Google Drive"
avisa `POST /api/foto_casal`. A função leva a foto à pasta do Drive, grava `x_studio_url_foto` e limpa `x_studio_foto`.
Uma vez por dia (`vercel.json`) ela repete para as fotos que ficaram paradas. Substitui o Google Script.
