# Pinata Frontend

Frontend prototype for [Pinata](../README.md), a SocialFi protocol designed for Solana where posting is free, every comment carries a small fee, and part of each fee fills a Piñata prize pool for the community.

Live: https://pinata-zeta.vercel.app/ · [Português](#-português)

> [!IMPORTANT]
> **Real wallet sign-in, simulated payments.** You sign in with a real Solana wallet on **Devnet**: the wallet signs a free message and the [Pinata API](../pinata_back/README.md) opens the session. Posts, comment fees, Piñata balances, and prizes are still kept in the browser: no transaction is sent to Solana yet.

## 🇺🇸 English

### Stack

- Next.js 16 (App Router) and React 19
- TypeScript
- Tailwind CSS v4
- Solana Wallet Adapter (`@solana/wallet-adapter-react`, `@solana/wallet-adapter-base`) and `@solana/web3.js`
- Zod for form and data validation
- [Pinata API](../pinata_back/README.md) for wallet sign-in (session cookie), `bs58` to encode the signature
- Posts, comments, votes, and Piñatas still persisted in `localStorage` (moving to the API next)
- Docker (multi-stage image) and Docker Compose

### Features

- **Solana wallet:** real connection through the Wallet Adapter (Devnet), live balance, and a supported wallets page
- **Accounts:** sign in with a Solana wallet, no password. The wallet signs a [Sign In With Solana](https://github.com/phantom/sign-in-with-solana) message (free, no transaction). The first sign-in creates the account and asks for a display name, username, and optional bio. **Connect with your wallet**, in the navbar, does it in one click: with one Solana wallet in the browser it uses that one, with several it opens the wallet picker
- **Dashboard:** posts published, paid comments, total comment value, recent activity, Piñata progress, burst action, and reward history
- **Feed:** home with Piñata Pool card and top trending posts, plus a Trending page sorted by vote balance
- **Posts and comments:** free posts from your profile; paid comments with a chosen value, minimum 0.005 SOL (simulated)
- **Votes:** upvotes and downvotes shared across every view
- **Creator Piñata:** 40% of each valid comment fills the post author's Piñata; at 60% of the target (1 SOL by default) the owner can burst it, and one eligible commenter from the current round receives the balance (simulated)
- **Profiles:** public profiles for every user, profile editing for your own account
- **Persistence:** the session is an API cookie; posts, votes, comments, and Piñata history survive a page refresh in the same browser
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

The wallet only signs the sign-in message for now. The connected wallet is the account: switching to another wallet signs you out. Comment payments and Piñata prizes are still simulated.

### How accounts and data are stored

Accounts live in the API's PostgreSQL. The session is the `pinata_session` cookie, set by the API on sign-in. It is HttpOnly, so page scripts cannot read it, and lasts 30 days. The rest is still in the browser:

| `localStorage` key | Content |
| --- | --- |
| `pinata-social-state-v2` | Posts, comments, votes, profiles, and Piñata winners |
| `pinata-wallet-name-v1` | Name of the last connected wallet, used to reconnect |

Validation rules, checked by the form and again by the API: username 3 to 20 characters (letters, numbers, underscore), display name 2 to 60 characters, bio up to 160 characters. A username already in use, including those of the demo profiles, is rejected.

> [!WARNING]
> Posts, comments, and votes are still prototype data in `localStorage`: the user can read or edit them, and they do not sync between browsers or devices. To reset them, clear the site data in your browser.

### Project structure

```text
app/          Routes (App Router)
components/   UI: WalletSignIn, AuthProvider, Navbar, PostCard, PostDetailModal, ProfileView, PinataPoolCard...
              Wallet: SolanaProvider (connection, wallet, balance hooks), WalletButton, WalletModal,
              WalletDirectory, WalletStatusCard
data/         Mock profiles, posts, comments, and winners; solanaWallets (supported wallet catalog)
interface/    TypeScript models
utils/        apiClient (calls to the API), authStore (wallet sign-in and session), socialStore (posts, votes, comments, Piñata),
              pinata (fee share and threshold math), solana (cluster, RPC, address helpers),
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
- Signing in needs the API: `docker compose --profile api up --build -d db api` (see [pinata_back](../pinata_back/README.md)). The app calls it at `http://localhost:8080`; set `NEXT_PUBLIC_API_URL` to use another address. Open the app at `http://localhost:3000` exactly: the API only accepts that origin (`FRONTEND_ORIGIN`).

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

1. In Phantom (Devnet), sign in with wallet A, complete the profile, and publish a post from your profile.
2. Sign out, switch Phantom to wallet B, sign in, open A's post, and comment with 1.5 SOL (simulated). 40% (0.6 SOL) goes to A's Piñata.
3. Sign out, switch back to wallet A, sign in, and open `/dashboard`. The Piñata is at 60%, so **Burst Piñata** is enabled. Click it and B wins.

### Next steps for Solana

- Transaction signing for paid comments through the connected wallet
- Anchor program on Devnet for comment payments, fee split, and Piñata vaults (PDAs)
- Verifiable randomness for draws
- Posts, comments, votes, and Piñatas read from the API instead of `localStorage`

---

## 🇧🇷 Português

> [!IMPORTANT]
> **Login real com a carteira, pagamentos simulados.** Você entra com uma carteira Solana de verdade na **Devnet**: a carteira assina uma mensagem grátis e a [API do Pinata](../pinata_back/README.md) abre a sessão. Posts, taxas de comentário, saldos da Piñata e prêmios continuam guardados no navegador: nenhuma transação é enviada para a Solana ainda.

### Stack

- Next.js 16 (App Router) e React 19
- TypeScript
- Tailwind CSS v4
- Solana Wallet Adapter (`@solana/wallet-adapter-react`, `@solana/wallet-adapter-base`) e `@solana/web3.js`
- Zod para validação de formulários e dados
- [API do Pinata](../pinata_back/README.md) para o login com carteira (cookie de sessão), `bs58` para codificar a assinatura
- Posts, comentários, votos e Piñatas ainda persistidos no `localStorage` (passam para a API em seguida)
- Docker (imagem multi-stage) e Docker Compose

### Funcionalidades

- **Carteira Solana:** conexão real pelo Wallet Adapter (Devnet), saldo em tempo real e página de carteiras compatíveis
- **Contas:** login com uma carteira Solana, sem senha. A carteira assina uma mensagem no formato [Sign In With Solana](https://github.com/phantom/sign-in-with-solana) (grátis, sem transação). O primeiro login cria a conta e pede nome de exibição, username e bio opcional. O botão **Connect with your wallet**, na navbar, faz tudo num clique: com uma carteira Solana no navegador ele usa essa, com várias abre o seletor de carteiras
- **Dashboard:** posts publicados, comentários pagos, valor total dos comentários, atividade recente, progresso da Piñata, ação de estourar e histórico de recompensas
- **Feed:** home com o card do Piñata Pool e os posts em alta, além da página Trending ordenada pelo saldo de votos
- **Posts e comentários:** posts grátis pelo perfil; comentários pagos com valor escolhido, mínimo de 0,005 SOL (simulado)
- **Votos:** positivos e negativos, sincronizados em todas as telas
- **Piñata do Criador:** 40% de cada comentário válido vai para a Piñata do autor do post; ao atingir 60% da meta (1 SOL por padrão) o dono pode estourá-la, e um comentarista elegível da rodada atual recebe o saldo (simulado)
- **Perfis:** perfil público de cada usuário e edição do seu próprio perfil
- **Persistência:** a sessão é um cookie da API; posts, votos, comentários e histórico da Piñata continuam após recarregar a página no mesmo navegador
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

Por enquanto a carteira só assina a mensagem de login. A carteira conectada é a conta: trocar para outra carteira encerra a sessão. Os pagamentos de comentários e os prêmios da Piñata continuam simulados.

### Como contas e dados são armazenados

As contas ficam no PostgreSQL da API. A sessão é o cookie `pinata_session`, criado pela API no login. Ele é HttpOnly, então os scripts da página não conseguem lê-lo, e vale por 30 dias. O resto ainda fica no navegador:

| Chave no `localStorage` | Conteúdo |
| --- | --- |
| `pinata-social-state-v2` | Posts, comentários, votos, perfis e vencedores da Piñata |
| `pinata-wallet-name-v1` | Nome da última carteira conectada, usado para reconectar |

Regras de validação, conferidas pelo formulário e de novo pela API: username de 3 a 20 caracteres (letras, números e underscore), nome de exibição de 2 a 60 caracteres, bio de até 160 caracteres. Um username já usado, inclusive os dos perfis de demonstração, é recusado.

> [!WARNING]
> Posts, comentários e votos ainda são dados de protótipo no `localStorage`: o usuário pode lê-los ou editá-los, e eles não sincronizam entre navegadores ou dispositivos. Para reiniciá-los, limpe os dados do site no navegador.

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
- Para entrar no app, a API precisa estar rodando: `docker compose --profile api up --build -d db api` (veja a [pinata_back](../pinata_back/README.md)). O app a chama em `http://localhost:8080`; defina `NEXT_PUBLIC_API_URL` para usar outro endereço. Abra o app exatamente em `http://localhost:3000`: a API só aceita essa origem (`FRONTEND_ORIGIN`).

#### Com Node.js

Requer Node.js 20.9 ou superior.

```bash
npm install
npm run dev
```

Abra http://localhost:3000. Scripts: `npm run dev`, `npm run build`, `npm run start`, `npm run lint`.

### Teste o fluxo completo

1. No Phantom (Devnet), entre com a carteira A, complete o perfil e publique um post pelo seu perfil.
2. Saia, troque o Phantom para a carteira B, entre, abra o post de A e comente com 1,5 SOL (simulado). 40% (0,6 SOL) vai para a Piñata de A.
3. Saia, volte para a carteira A, entre e abra `/dashboard`. A Piñata está em 60%, então **Burst Piñata** fica habilitado. Clique e B ganha.

### Próximos passos na Solana

- Assinatura de transações nos comentários pagos pela carteira conectada
- Programa Anchor na Devnet para pagamento de comentários, divisão de taxas e cofres da Piñata (PDAs)
- Aleatoriedade verificável nos sorteios
- Posts, comentários, votos e Piñatas lidos da API, no lugar do `localStorage`
