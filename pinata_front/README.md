# Pinata Frontend

Frontend prototype for [Pinata](../README.md), a SocialFi protocol designed for Solana where posting is free, every comment carries a small fee, and part of each fee fills a Piñata prize pool for the community.

Live: https://pinata-zeta.vercel.app/ · [Português](#-português)

> [!IMPORTANT]
> **Real sign-in, real paid comments, on Devnet.** You sign in with a Solana wallet: it signs a free message and the [Pinata API](../pinata_back/README.md) opens the session. Posts, comments, votes, and profiles come from the API. A paid comment is a real Devnet transaction, signed by your wallet and checked by the API before it is published. Creators open, burst, and pay out their Piñata from the dashboard, also with real transactions.

## 🇺🇸 English

### Stack

- Next.js 16 (App Router) and React 19
- TypeScript
- Tailwind CSS v4
- Solana Wallet Adapter (`@solana/wallet-adapter-react`, `@solana/wallet-adapter-base`) and `@solana/web3.js`
- Zod for form and data validation
- [Pinata API](../pinata_back/README.md) for wallet sign-in (session cookie), `bs58` to encode the signature
- Posts, comments, votes, profiles, and Piñatas loaded from the API; paid comments sent to the Pinata program on Devnet (`@solana/web3.js`, `buffer`)
- Docker (multi-stage image) and Docker Compose

### Features

- **Solana wallet:** real connection through the Wallet Adapter (Devnet), live balance, and a supported wallets page
- **Accounts:** sign in with a Solana wallet, no password. The wallet signs a [Sign In With Solana](https://github.com/phantom/sign-in-with-solana) message (free, no transaction). The first sign-in creates the account and asks for a display name, username, and optional bio. **Connect with your wallet**, in the navbar, does it in one click: with one Solana wallet in the browser it uses that one, with several it opens the wallet picker
- **Dashboard:** posts published, the comments your wallet paid for and their total value, your Piñata (create, burst; the payout is automatic), and reward history
- **Feed:** home with Piñata Pool card and top trending posts, plus a Trending page sorted by votes, comments, or SOL paid
- **Posts and comments:** free posts from your profile. Paid comments with a chosen value from the on-chain minimum (0.005 SOL on Devnet): the API prepares the payment, your wallet signs `pay_comment`, and the API publishes the comment once it finds the payment on Solana. Each paid comment links to its transaction. Anyone with a wallet can comment, signed in or not, but only on posts whose author has an open Piñata
- **Votes:** upvotes and downvotes, one per account and post, saved by the API
- **Creator Piñata:** 35% of each paid comment fills the post author's Piñata on Solana. Profiles and the dashboard show its prize, target, tickets, and early-burst minimum, read live from the chain. On the dashboard the creator signs each step with the wallet: **Create Piñata** (target and early-burst minimum within the on-chain ranges), **Burst Piñata** (from that minimum; the MagicBlock VRF oracle draws the winner in a few seconds), and **Pay the winner** (pays the prize and closes the round, so a new one can be opened)
- **Piñata Pool:** the home card shows the platform Piñata (prize, target, tickets) read from Solana, and the latest winners come from the API
- **Profiles:** public profiles for every user, profile editing for your own account
- **Persistence:** everything lives in the API (PostgreSQL) and on Solana, so it is the same in every browser and device
- Responsive layout

### Routes

| Route | Description |
| --- | --- |
| `/` | Home feed, Piñata Pool, how it works, recent winners, Solana wallet status card |
| `/trending` | All posts with sorting |
| `/login` | Sign in with a wallet; after the first sign-in, complete the profile |
| `/dashboard` | Signed-in account overview and Piñata burst (redirects to `/login` when signed out) |
| `/me` | Redirects to the signed-in user's profile |
| `/profile/[handle]` | Public profile; on your own profile you can publish posts and edit your details |
| `/wallets` | Supported Solana wallets, browser detection, connection status, and Devnet faucet guide |

### Solana wallet connection

"Connect with your wallet" (signed out) and "Connect Wallet" (signed in) open a wallet picker built on the [Solana Wallet Adapter](https://github.com/anza-xyz/wallet-adapter):

- Wallets are detected through the **Wallet Standard**, so only wallets that register a Solana account appear. EVM-only wallets such as Ronin, or MetaMask without a Solana account, are ignored.
- Supported and recommended: **Phantom, Solflare, Backpack, and Trust Wallet**. Any other Wallet Standard Solana wallet also works. Wallets that are not installed are shown with an install link.
- Once connected, the navbar shows the wallet icon, the shortened address, and the **real balance** read from the RPC, updated live. The menu lets you copy the address, open it in Solana Explorer, change wallet, or disconnect.
- The chosen wallet is remembered (`pinata-wallet-name-v1` in `localStorage`) and reconnects silently on the next visit.
- The **Solana wallets** card on the home page, visible even when signed out, shows whether this browser has a compatible wallet and opens `/wallets`. That page lists the supported wallets, which ones this browser has, the connected account, why a wallet might be missing, and a link to the [Solana Faucet](https://faucet.solana.com) for Devnet SOL.

The app always uses Solana Devnet through the public Devnet RPC (`utils/solana.ts`).

The wallet signs the sign-in message and the comment payments. The connected wallet is the account: switching to another wallet signs you out. A comment is paid by whichever wallet is connected, even when you are signed out.

### How accounts and data are stored

Accounts, posts, comments, and votes live in the API's PostgreSQL; money and Piñatas live on Solana. The session is the `pinata_session` cookie, set by the API on sign-in. It is HttpOnly, so page scripts cannot read it, and lasts 30 days. The browser keeps only one `localStorage` key, `pinata-wallet-name-v1`: the last connected wallet, used to reconnect.

Validation rules, checked by the form and again by the API: username 3 to 20 characters (letters, numbers, underscore), display name 2 to 60 characters, bio up to 160 characters. A username already in use is rejected.

### Project structure

```text
app/          Routes (App Router); app/api/[...path] is the same-origin proxy to the API
components/   UI: WalletSignIn, AuthProvider, Navbar, PostCard, PostDetailModal, ProfileView, PinataPoolCard...
              Wallet: SolanaProvider (connection, wallet, balance hooks), WalletButton, WalletModal,
              WalletDirectory, WalletStatusCard
data/         solanaWallets (supported wallet catalog)
interface/    TypeScript models
utils/        apiClient (calls to the API), authStore (wallet sign-in and session), socialStore (posts, votes, comments,
              profiles, Piñatas from the API), pinataProgram (the program's instructions and addresses), solana (cluster, RPC, SOL and address helpers),
              sorting and time helpers
```

### Getting started

#### With Docker

The app is containerized. The services are defined in `compose.yaml` at the repository root, so run these commands from there (one level above this folder):

```bash
docker compose up --build            # production build on http://localhost:3000
docker compose --profile dev watch   # development server with hot reload
docker compose down                  # stop and remove the containers
```

- `front` (default) builds the `runner` stage of the [Dockerfile](Dockerfile): a Node.js 24 Alpine image that runs the Next.js standalone server (`output: "standalone"` in `next.config.ts`) as the non-root `node` user, with only the files the server needs.
- `front-dev` (profile `dev`) builds the `dev` stage and runs `next dev`. [Compose Watch](https://docs.docker.com/compose/how-tos/file-watch/) copies each file you save into the container, so hot reload works on Windows and macOS without polling. Changes to `package.json` or `package-lock.json` rebuild the image.
- Both use port 3000, so run one at a time. With the standalone Compose binary, write `docker-compose` instead of `docker compose`.
- Signing in needs the API: `docker compose --profile api up --build -d db api crank` (see [pinata_back](../pinata_back/README.md)). The browser never calls the API directly: it calls `/api/...` on the app, and the app's server forwards the request to `API_URL` (`pinata_front/.env`, copied from `.env.example`; `http://api:8080` in Docker). The API's address never reaches the browser. When the API runs on a public host, the proxy also sends `API_PROXY_KEY`, a server-side secret kept in `pinata_front/.env.local` (git-ignored, loaded by Compose at run time, never in the image) or in Vercel's variables. Open the app at `http://localhost:3000` exactly: that is the domain written in the sign-in message (`FRONTEND_ORIGIN`).

#### With Node.js

Requires Node.js 20.9 or later.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

| Script | Description |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |

### Try the full flow

You need two Phantom wallets on Devnet with some Devnet SOL: A (the creator) and B (the commenter). Start the API first (see [pinata_back](../pinata_back/README.md)).

1. With wallet A, click **Connect with your wallet**, sign the message, and complete the profile.
2. Open `/dashboard`, set the target and the early-burst minimum, and click **Create Piñata**. Then publish a post from your profile.
3. Sign out, switch Phantom to wallet B, and sign in. Open A's post, write a comment, and click **Comment**: Phantom asks you to approve the payment.
4. The comment appears once the API confirms the payment. Its **view transaction** link shows the split on Solana Explorer (35% creator, 35% creator Piñata, 20% platform Piñata, 10% platform), and A's Piñata prize grows on the profile.
5. Sign out, switch back to wallet A, and open `/dashboard`. Once the prize reaches the early-burst minimum, click **Burst Piñata**. The oracle draws B as the winner and, seconds later, the crank pays B and records the win: the dashboard shows it on its own, and A can open the next Piñata. A Piñata that reaches 100% of its target bursts without anyone clicking.

### Next steps for Solana

- Mainnet launch (the code is ready; see "Going to mainnet" in [pinata_back](../pinata_back/README.md))
- Blinks for paid comments, USDC support

---

## 🇧🇷 Português

> [!IMPORTANT]
> **Login real e comentários pagos de verdade, na Devnet.** Você entra com uma carteira Solana: ela assina uma mensagem grátis e a [API do Pinata](../pinata_back/README.md) abre a sessão. Posts, comentários, votos e perfis vêm da API. Um comentário pago é uma transação real na Devnet, assinada pela sua carteira e conferida pela API antes de ser publicado. Os criadores abrem, estouram e pagam a Piñata pelo dashboard, também com transações reais.

### Stack

- Next.js 16 (App Router) e React 19
- TypeScript
- Tailwind CSS v4
- Solana Wallet Adapter (`@solana/wallet-adapter-react`, `@solana/wallet-adapter-base`) e `@solana/web3.js`
- Zod para validação de formulários e dados
- [API do Pinata](../pinata_back/README.md) para o login com carteira (cookie de sessão), `bs58` para codificar a assinatura
- Posts, comentários, votos, perfis e Piñatas carregados da API; comentários pagos enviados ao programa do Pinata na Devnet (`@solana/web3.js`, `buffer`)
- Docker (imagem multi-stage) e Docker Compose

### Funcionalidades

- **Carteira Solana:** conexão real pelo Wallet Adapter (Devnet), saldo em tempo real e página de carteiras compatíveis
- **Contas:** login com uma carteira Solana, sem senha. A carteira assina uma mensagem no formato [Sign In With Solana](https://github.com/phantom/sign-in-with-solana) (grátis, sem transação). O primeiro login cria a conta e pede nome de exibição, username e bio opcional. O botão **Connect with your wallet**, na navbar, faz tudo num clique: com uma carteira Solana no navegador ele usa essa, com várias abre o seletor de carteiras
- **Dashboard:** posts publicados, os comentários que a sua carteira pagou e o valor total, a sua Piñata (criar, estourar; o pagamento é automático) e o histórico de recompensas
- **Feed:** home com o card do Piñata Pool e os posts em alta, além da página Trending ordenada por votos, comentários ou SOL pago
- **Posts e comentários:** posts grátis pelo perfil. Comentários pagos com valor escolhido a partir do mínimo on-chain (0,005 SOL na Devnet): a API prepara o pagamento, a sua carteira assina o `pay_comment` e a API publica o comentário quando encontra o pagamento na Solana. Cada comentário pago tem link para a transação. Qualquer pessoa com carteira comenta, com ou sem login, mas só em posts cujo autor tem uma Piñata aberta
- **Votos:** positivos e negativos, um por conta e post, guardados pela API
- **Piñata do Criador:** 35% de cada comentário pago vai para a Piñata do autor do post na Solana. O perfil e o dashboard mostram o prêmio, a meta, os bilhetes e o mínimo para estourar antes, lidos ao vivo da blockchain. No dashboard, o criador assina cada etapa com a carteira: **Create Piñata** (meta e mínimo dentro das faixas on-chain), **Burst Piñata** (a partir desse mínimo; o oráculo VRF da MagicBlock sorteia o vencedor em poucos segundos) e **Pay the winner** (paga o prêmio e fecha a rodada, para abrir uma nova)
- **Piñata Pool:** o card da home mostra a Piñata da plataforma (prêmio, meta, bilhetes) lida da Solana, e os últimos vencedores vêm da API
- **Perfis:** perfil público de cada usuário e edição do seu próprio perfil
- **Persistência:** tudo fica na API (PostgreSQL) e na Solana, então é igual em qualquer navegador ou dispositivo
- Layout responsivo

### Rotas

| Rota | Descrição |
| --- | --- |
| `/` | Feed inicial, Piñata Pool, como funciona, vencedores recentes, card de status da carteira Solana |
| `/trending` | Todos os posts com ordenação |
| `/login` | Entrar com a carteira; depois do primeiro login, completar o perfil |
| `/dashboard` | Visão geral da conta e estouro da Piñata (redireciona para `/login` sem sessão) |
| `/me` | Redireciona para o perfil do usuário logado |
| `/profile/[handle]` | Perfil público; no seu próprio perfil você publica posts e edita seus dados |
| `/wallets` | Carteiras Solana compatíveis, detecção no navegador, status da conexão e guia de faucet da Devnet |

### Conexão de carteira Solana

Os botões "Connect with your wallet" (sem login) e "Connect Wallet" (com login) abrem um seletor de carteiras feito com o [Solana Wallet Adapter](https://github.com/anza-xyz/wallet-adapter):

- As carteiras são detectadas pelo **Wallet Standard**, então só aparecem carteiras que registram uma conta Solana. Carteiras só-EVM como a Ronin, ou a MetaMask sem conta Solana, são ignoradas.
- Compatíveis e recomendadas: **Phantom, Solflare, Backpack e Trust Wallet**. Qualquer outra carteira Solana com Wallet Standard também funciona. Carteiras não instaladas aparecem com link de instalação.
- Depois de conectar, a navbar mostra o ícone da carteira, o endereço abreviado e o **saldo real** lido do RPC, atualizado em tempo real. O menu permite copiar o endereço, abrir no Solana Explorer, trocar de carteira ou desconectar.
- A carteira escolhida é lembrada (`pinata-wallet-name-v1` no `localStorage`) e reconecta sozinha na próxima visita.
- O card **Solana wallets** na home, visível mesmo sem login, mostra se o navegador tem uma carteira compatível e abre a `/wallets`. Essa página lista as carteiras compatíveis, quais o navegador tem, a conta conectada, por que uma carteira pode não aparecer e um link para o [Solana Faucet](https://faucet.solana.com) para pegar SOL de Devnet.

O app sempre usa a Solana Devnet pelo RPC público da Devnet (`utils/solana.ts`).

A carteira assina a mensagem de login e os pagamentos dos comentários. A carteira conectada é a conta: trocar para outra carteira encerra a sessão. Um comentário é pago pela carteira conectada, mesmo sem login.

### Como contas e dados são armazenados

Contas, posts, comentários e votos ficam no PostgreSQL da API; o dinheiro e as Piñatas ficam na Solana. A sessão é o cookie `pinata_session`, criado pela API no login. Ele é HttpOnly, então os scripts da página não conseguem lê-lo, e vale por 30 dias. O navegador guarda só uma chave no `localStorage`, `pinata-wallet-name-v1`: a última carteira conectada, usada para reconectar.

Regras de validação, conferidas pelo formulário e de novo pela API: username de 3 a 20 caracteres (letras, números e underscore), nome de exibição de 2 a 60 caracteres, bio de até 160 caracteres. Um username já usado é recusado.

### Como rodar

#### Com Docker

O app está containerizado. Os serviços ficam no `compose.yaml` da raiz do repositório, então rode estes comandos de lá (uma pasta acima desta):

```bash
docker compose up --build            # build de produção em http://localhost:3000
docker compose --profile dev watch   # servidor de desenvolvimento com hot reload
docker compose down                  # para e remove os containers
```

- `front` (padrão) gera o estágio `runner` do [Dockerfile](Dockerfile): uma imagem Node.js 24 Alpine que roda o servidor standalone do Next.js (`output: "standalone"` no `next.config.ts`) com o usuário sem privilégios `node`, só com os arquivos de que o servidor precisa.
- `front-dev` (perfil `dev`) gera o estágio `dev` e roda o `next dev`. O [Compose Watch](https://docs.docker.com/compose/how-tos/file-watch/) copia cada arquivo que você salva para dentro do container, então o hot reload funciona no Windows e no macOS sem polling. Mudanças no `package.json` ou no `package-lock.json` geram a imagem de novo.
- Os dois usam a porta 3000, então rode um de cada vez. Com o Compose avulso, use `docker-compose` no lugar de `docker compose`.
- Para entrar no app, a API precisa estar rodando: `docker compose --profile api up --build -d db api crank` (veja a [pinata_back](../pinata_back/README.md)). O navegador nunca chama a API diretamente: ele chama `/api/...` no próprio app, e o servidor do app repassa o pedido para o `API_URL` (`pinata_front/.env`, copiado do `.env.example`; `http://api:8080` no Docker). O endereço da API nunca chega ao navegador. Quando a API roda num host público, o proxy também envia a `API_PROXY_KEY`, um segredo do servidor guardado no `pinata_front/.env.local` (fora do Git, carregado pelo Compose na hora de rodar e nunca colocado na imagem) ou nas variáveis da Vercel. Abra o app exatamente em `http://localhost:3000`: é o domínio escrito na mensagem de login (`FRONTEND_ORIGIN`).

#### Com Node.js

Requer Node.js 20.9 ou superior.

```bash
npm install
npm run dev
```

Abra http://localhost:3000. Scripts: `npm run dev`, `npm run build`, `npm run start`, `npm run lint`.

### Teste o fluxo completo

Você precisa de duas carteiras no Phantom, na Devnet e com algum SOL de Devnet: A (o criador) e B (quem comenta). Suba a API antes (veja a [pinata_back](../pinata_back/README.md)).

1. Com a carteira A, clique em **Connect with your wallet**, assine a mensagem e complete o perfil.
2. Abra o `/dashboard`, escolha a meta e o mínimo para estourar e clique em **Create Piñata**. Depois publique um post pelo seu perfil.
3. Saia, troque o Phantom para a carteira B e entre. Abra o post de A, escreva um comentário e clique em **Comment**: o Phantom pede para você aprovar o pagamento.
4. O comentário aparece quando a API confirma o pagamento. O link **view transaction** mostra a divisão no Solana Explorer (35% criador, 35% Piñata do criador, 20% Piñata da plataforma, 10% plataforma), e o prêmio da Piñata de A cresce no perfil.
5. Saia, volte para a carteira A e abra o `/dashboard`. Quando o prêmio chegar ao mínimo, clique em **Burst Piñata**. O oráculo sorteia B como vencedor e, segundos depois, o crank paga B e registra a vitória: o dashboard mostra isso sozinho, e A pode abrir a próxima Piñata. Uma Piñata que chega a 100% da meta estoura sem ninguém clicar.

### Próximos passos na Solana

- Lançamento na mainnet (o código está pronto; veja "Indo para a mainnet" na [pinata_back](../pinata_back/README.md))
- Blinks para comentários pagos, suporte a USDC
