<p align="center">
  <img src="pinata_front/public/pinataA.png" alt="Pinata logo" width="120" />
</p>

<h1 align="center">Pinata</h1>

<p align="center">
  <strong>Better conversations. Shared rewards.</strong><br />
  A SocialFi protocol, designed for Solana, where every comment is a small economic action.
</p>

<p align="center">
  <a href="https://pinata-zeta.vercel.app/">Live app</a> ·
  <a href="https://github.com/samirdourado/pinata">GitHub</a> ·
  <a href="https://www.youtube.com/watch?v=ev8Xz9rm4Nk">Pitch video</a> ·
  <a href="https://www.youtube.com/watch?v=Un_GRtISO6M">Demo video</a> ·
  <a href="#-português">Português</a>
</p>

> [!IMPORTANT]
> **Prototype status: everything is real, on Devnet.** You sign in with a Solana wallet (Phantom, Solflare, Backpack, Trust Wallet, or any other Wallet Standard wallet): it signs a free message and the Rust API (`pinata_back/api`) opens the session. Posts, comments, votes, and profiles live in the API's PostgreSQL. **A paid comment is a real Devnet transaction** to the Pinata program, signed by the wallet and checked by the API before the comment is published. Creators open and burst their Piñatas from the app with real transactions, and an automation service (the crank) bursts full Piñatas, pays the winners, and records them. The code is ready for mainnet; only the launch is pending (see [Roadmap](#roadmap)).

---

## 🇺🇸 English

### What is Pinata?

Social platforms are full of spam, bots, and low-effort replies, because commenting costs nothing. Creators generate the engagement, but platforms capture almost all of the value.

Pinata turns each public comment into a lightweight economic action:

- **Posting is free.** Anyone can start a conversation.
- **Commenting has a tiny fee**, starting at 0.005 SOL. The commenter chooses the value. This filters spam and bots and makes every reply deliberate.
- **The fee is shared** on-chain: 35% to the post creator, 35% to the **Creator Piñata**, 20% to the platform Piñata, and 10% to the platform.
- **The Creator Piñata** is a prize pool on every profile, on Solana. The creator picks its target and an early-burst minimum, can **burst** it from that minimum (it bursts by itself at 100%), and a verifiable random draw picks the commenter who wins it. A new round can be opened right after.
- **The Platform Piñata Pool**, funded by protocol fees, runs a monthly draw for active commenters.

Creators earn from conversation, commenters are rewarded for showing up, and quality wins over volume.

### What works today

| Area | Status |
| --- | --- |
| Sign-in with a Solana wallet (no password), profile setup on first sign-in | ✅ Working, through the API |
| Personal dashboard (posts, paid comments, comment value, Piñata, rewards) | ✅ Working |
| Free posts, paid comments with a chosen value (min 0.005 SOL) | ✅ Working, paid on **Solana Devnet** |
| Upvotes/downvotes and trending ranking | ✅ Working |
| Creator Piñata: open, burst (VRF draw), automatic payout to the winner | ✅ Working, on **Solana Devnet** |
| Automatic bursts at 100%, platform Piñata on the 1st of the month, winner history | ✅ Working (crank service) |
| Platform Piñata Pool card with monthly countdown, latest winners | ✅ Working, read from Solana and the API |
| Profile editing and public profiles | ✅ Working |
| Persistence (accounts, posts, votes, comments, Piñata history) | ✅ Working, in PostgreSQL and on Solana |
| Solana wallet connection (Wallet Adapter, Devnet) with real balance, signatures and payments | ✅ Working |
| Supported wallets page (`/wallets`) with detection and Devnet faucet guide | ✅ Working |
| On-chain fees, Piñata vaults, and verifiable draws (MagicBlock VRF) | ✅ Working, on **Solana Devnet** |

### Blockchain and tools

- **Blockchain:** Solana Devnet. Wallets connect through the Solana Wallet Adapter; paid comments are sent to the Pinata program (Rust/Anchor) and split on-chain.
- **Solana libraries:** `@solana/wallet-adapter-react`, `@solana/wallet-adapter-base`, `@solana/web3.js` (Wallet Standard detection, so EVM-only wallets are ignored)
- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Validation:** Zod
- **Auth:** Sign In With Solana (the wallet signs a message), checked by the API, which keeps the session in an HttpOnly cookie
- **Hosting:** Vercel
- **Containers:** Docker and Docker Compose (production image and development server)
- **On-chain:** Anchor program (Rust) with PDAs for fee splits and Piñata vaults, and MagicBlock VRF for fair draws; Rust API (Axum, PostgreSQL) and a Rust crank for the automatic draws
- **Planned:** SPL tokens (USDC and community tokens), Solana Actions and Blinks for paid comments anywhere on the web

### Composability

Pinata is designed around Solana primitives, so each piece can plug into the wider ecosystem:

- **SPL tokens:** comment fees and prizes in SOL, USDC, or a creator's community token
- **PDAs:** one Piñata vault per creator, auditable by anyone
- **Verifiable randomness:** provably fair Piñata draws
- **Blinks / Solana Actions:** pay-to-comment from X, Discord, or any site that renders Blinks
- **Wallet Adapter:** any Solana wallet, no custom onboarding

### Go-to-market and business model

- **Revenue:** a small protocol share of every paid comment. Pinata only earns when conversations create value.
- **Beachhead:** Brazilian crypto communities, with Superteam Brasil, onboarding creators who already have engaged audiences (builders, educators, community leads).
- **Distribution:** creators bring their audiences; Blinks let paid comments live where audiences already are; the Piñata draws give commenters a reason to come back and invite others.
- **Expansion:** creators across Latin America, then any community that wants spam-free, rewarded discussion.
- **Demand validation (next steps):** pilot with a small group of Brazilian Solana creators on Devnet, measuring comment quality, repeat commenters, and creator earnings.

### Roadmap

1. ✅ Frontend MVP: feed, trending, profiles, paid comments, Creator Piñata, Platform Pool UI
2. ✅ Accounts: registration, sign-in, dashboard, local persistence
3. ✅ Real wallet connection with Solana Wallet Adapter on Devnet (address and balance)
4. ✅ Anchor program: comment payments, fee split, Piñata vaults in PDAs, MagicBlock VRF draws (on Devnet; see [pinata_back](pinata_back/README.md))
5. ✅ Verifiable randomness for Piñata and Platform Pool draws, with automatic bursts and payouts (crank)
6. ✅ API (Rust, Axum, PostgreSQL): sign-in with the wallet, posts, comments checked against their on-chain payment, votes, and Piñatas
7. ⏳ Blinks for paid comments, USDC support
8. ⏳ Creator pilot in Brazil, then mainnet

### Team

- **Samir Dourado** ([@samirdourado](https://github.com/samirdourado)): founder, product, and full-stack development

Location: **Brazil** 🇧🇷

### Videos

The pitch and the demo are on YouTube, narrated in English with English subtitles. The video files are not stored in this repository. The `videos/` folder keeps the bilingual scripts, the subtitle files in English and Brazilian Portuguese, and the tooling that records and renders the videos (see [videos/README.md](videos/README.md)). The videos were recorded before the real wallet connection, so they show the earlier simulated wallet.

| Video | Watch | Script (EN and pt-BR) | Subtitles |
| --- | --- | --- | --- |
| Pitch (~2:45) | [YouTube](https://www.youtube.com/watch?v=ev8Xz9rm4Nk) | [pitch-video-script.md](videos/pitch-video-script.md) | [EN](videos/pitch-video-en.srt) · [pt-BR](videos/pitch-video-pt-BR.srt) |
| Demo (~2:45) | [YouTube](https://www.youtube.com/watch?v=Un_GRtISO6M) | [demo-video-script.md](videos/demo-video-script.md) | [EN](videos/demo-video-en.srt) · [pt-BR](videos/demo-video-pt-BR.srt) |

### Repository structure

```text
pinata/
├── compose.yaml    Docker Compose services (frontend, API, PostgreSQL and Solana toolchain)
├── pinata_back/    Solana program (Rust/Anchor), API (Rust/Axum + PostgreSQL) and Devnet CLI (see pinata_back/README.md)
├── pinata_front/   Next.js frontend (see pinata_front/README.md)
└── videos/         Pitch/demo scripts, EN and pt-BR subtitles, capture and render scripts (the videos are on YouTube)
```

### Run locally

**With Docker (recommended).** You only need [Docker](https://docs.docker.com/get-docker/) with Compose; Node.js is not required. Run these from the repository root:

```bash
# Once: copy the settings, then set POSTGRES_PASSWORD (long and random) in pinata_back/.env
cp pinata_back/.env.example pinata_back/.env
cp pinata_front/.env.example pinata_front/.env

# Backend: PostgreSQL, the API and the crank (see pinata_back/README.md)
docker compose --profile api up --build -d db api crank

# Production build of the web app
docker compose up --build        # add -d to run in the background

# Development server with hot reload
docker compose --profile dev watch
```

| Command | What it does |
| --- | --- |
| `docker compose up --build` | Builds the production image (`front` service) and serves it |
| `docker compose --profile dev watch` | Runs `next dev` in a container (`front-dev` service) and syncs every file you save into it |
| `docker compose logs -f` | Follows the logs of the running services |
| `docker compose down` | Stops and removes the containers |

Both services use port 3000, so run one at a time. If your Docker installation only has the standalone Compose binary, write `docker-compose` instead of `docker compose`. In development mode, a change to `package.json` or `package-lock.json` rebuilds the image automatically.

**Without Docker.** Requires Node.js 20.9 or later:

```bash
cd pinata_front
npm install
npm run dev
```

Either way, open http://localhost:3000 and sign in with a Solana wallet such as [Phantom](https://phantom.com/download), set to Devnet. To try a full Piñata round, follow "Try the full flow" in [pinata_front](pinata_front/README.md). The **Solana wallets** card on the home page opens [`/wallets`](https://pinata-zeta.vercel.app/wallets), which lists the supported wallets, shows which ones your browser has, and links to the [Solana Faucet](https://faucet.solana.com) for free Devnet SOL.

---

## 🇧🇷 Português

> [!IMPORTANT]
> **Status do protótipo: tudo é real, na Devnet.** Você entra com uma carteira Solana (Phantom, Solflare, Backpack, Trust Wallet ou qualquer outra compatível com o Wallet Standard): ela assina uma mensagem grátis e a API em Rust (`pinata_back/api`) abre a sessão. Posts, comentários, votos e perfis ficam no PostgreSQL da API. **Um comentário pago é uma transação real na Devnet** para o programa do Pinata, assinada pela carteira e conferida pela API antes de o comentário ser publicado. Os criadores abrem e estouram as Piñatas pelo app com transações reais, e um serviço de automação (o crank) estoura as Piñatas cheias, paga os vencedores e os registra. O código está pronto para a mainnet; só falta o lançamento (veja o [Roadmap](#roadmap-1)).

### O que é o Pinata?

As redes sociais estão cheias de spam, bots e respostas sem esforço, porque comentar não custa nada. Os criadores geram o engajamento, mas as plataformas ficam com quase todo o valor.

O Pinata transforma cada comentário público em uma pequena ação econômica:

- **Publicar é grátis.** Qualquer pessoa pode começar uma conversa.
- **Comentar tem uma pequena taxa**, a partir de 0,005 SOL. Quem comenta escolhe o valor. Isso filtra spam e bots e torna cada resposta intencional.
- **A taxa é dividida** on-chain: 35% para o criador do post, 35% para a **Piñata do Criador**, 20% para a Piñata da plataforma e 10% para a plataforma.
- **A Piñata do Criador** é um prêmio em cada perfil, na Solana. O criador escolhe a meta e um mínimo para estourar antes, pode **estourá-la** a partir desse mínimo (em 100% ela estoura sozinha), e um sorteio aleatório verificável escolhe o comentarista que leva o prêmio. Uma nova rodada pode ser aberta em seguida.
- **O Piñata Pool da plataforma**, financiado pelas taxas do protocolo, faz um sorteio mensal entre comentaristas ativos.

Criadores ganham com a conversa, comentaristas são recompensados por participar, e a qualidade vence o volume.

### O que funciona hoje

| Área | Status |
| --- | --- |
| Login com carteira Solana (sem senha), perfil criado no primeiro login | ✅ Funcionando, pela API |
| Dashboard pessoal (posts, comentários pagos, valor, Piñata, recompensas) | ✅ Funcionando |
| Posts grátis e comentários pagos com valor escolhido (mín. 0,005 SOL) | ✅ Funcionando, pago na **Solana Devnet** |
| Votos positivos/negativos e ranking de posts em alta | ✅ Funcionando |
| Piñata do Criador: abrir, estourar (sorteio VRF), pagamento automático ao vencedor | ✅ Funcionando, na **Solana Devnet** |
| Estouros automáticos em 100%, Piñata da plataforma no dia 1º, histórico de vencedores | ✅ Funcionando (serviço crank) |
| Card do Piñata Pool da plataforma com contagem regressiva mensal, últimos vencedores | ✅ Funcionando, lido da Solana e da API |
| Edição de perfil e perfis públicos | ✅ Funcionando |
| Persistência (contas, posts, votos, comentários, histórico) | ✅ Funcionando, no PostgreSQL e na Solana |
| Conexão de carteira Solana (Wallet Adapter, Devnet) com saldo real, assinaturas e pagamentos | ✅ Funcionando |
| Página de carteiras compatíveis (`/wallets`) com detecção e guia de faucet da Devnet | ✅ Funcionando |
| Taxas, cofres da Piñata e sorteios verificáveis on-chain (VRF da MagicBlock) | ✅ Funcionando, na **Solana Devnet** |

### Blockchain e ferramentas

- **Blockchain:** Solana Devnet. As carteiras conectam pelo Solana Wallet Adapter; os comentários pagos vão para o programa do Pinata (Rust/Anchor) e são divididos on-chain.
- **Bibliotecas Solana:** `@solana/wallet-adapter-react`, `@solana/wallet-adapter-base`, `@solana/web3.js` (detecção pelo Wallet Standard, então carteiras só-EVM são ignoradas)
- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Validação:** Zod
- **Autenticação:** Sign In With Solana (a carteira assina uma mensagem), conferida pela API, que guarda a sessão num cookie HttpOnly
- **Hospedagem:** Vercel
- **Containers:** Docker e Docker Compose (imagem de produção e servidor de desenvolvimento)
- **On-chain:** programa Anchor (Rust) com PDAs para a divisão das taxas e os cofres da Piñata, e VRF da MagicBlock para sorteios justos; API em Rust (Axum, PostgreSQL) e um crank em Rust para os sorteios automáticos
- **Planejado:** tokens SPL (USDC e tokens de comunidade), Solana Actions e Blinks para comentários pagos em qualquer lugar da web

### Composabilidade

O Pinata foi pensado sobre primitivas da Solana, para que cada parte se conecte ao ecossistema:

- **Tokens SPL:** taxas e prêmios em SOL, USDC ou no token de comunidade do criador
- **PDAs:** um cofre de Piñata por criador, auditável por qualquer pessoa
- **Aleatoriedade verificável:** sorteios da Piñata comprovadamente justos
- **Blinks / Solana Actions:** comentar pagando direto no X, no Discord ou em qualquer site que renderize Blinks
- **Wallet Adapter:** qualquer carteira Solana, sem onboarding próprio

### Go-to-market e modelo de negócio

- **Receita:** uma pequena parte do protocolo em cada comentário pago. O Pinata só ganha quando as conversas geram valor.
- **Mercado inicial:** comunidades cripto do Brasil, com a Superteam Brasil, trazendo criadores que já têm audiências engajadas (builders, educadores, líderes de comunidade).
- **Distribuição:** criadores trazem suas audiências; os Blinks levam os comentários pagos para onde o público já está; os sorteios da Piñata dão motivo para voltar e convidar outras pessoas.
- **Expansão:** criadores de toda a América Latina e, depois, qualquer comunidade que queira discussões sem spam e com recompensas.
- **Validação de demanda (próximos passos):** piloto com um pequeno grupo de criadores Solana brasileiros na Devnet, medindo qualidade dos comentários, comentaristas recorrentes e ganhos dos criadores.

### Roadmap

1. ✅ MVP de frontend: feed, posts em alta, perfis, comentários pagos, Piñata do Criador, interface do Pool da plataforma
2. ✅ Contas: cadastro, login, dashboard, persistência local
3. ✅ Conexão real de carteira com Solana Wallet Adapter na Devnet (endereço e saldo)
4. ✅ Programa Anchor: pagamento de comentários, divisão de taxas, cofres da Piñata em PDAs, sorteios com a VRF da MagicBlock (na Devnet; veja a [pinata_back](pinata_back/README.md))
5. ✅ Aleatoriedade verificável nos sorteios da Piñata e do Pool, com estouros e pagamentos automáticos (crank)
6. ✅ API (Rust, Axum, PostgreSQL): login com a carteira, posts, comentários conferidos contra o pagamento on-chain, votos e Piñatas
7. ⏳ Blinks para comentários pagos, suporte a USDC
8. ⏳ Piloto com criadores no Brasil e, depois, mainnet

### Time

- **Samir Dourado** ([@samirdourado](https://github.com/samirdourado)): fundador, produto e desenvolvimento full-stack

Localização: **Brasil** 🇧🇷

### Vídeos

O pitch e a demo estão no YouTube, com narração e legendas em inglês. Os arquivos de vídeo não ficam neste repositório. A pasta `videos/` guarda os roteiros bilíngues, as legendas em inglês e em português do Brasil e as ferramentas que gravam e renderizam os vídeos (veja [videos/README.md](videos/README.md)). Os vídeos foram gravados antes da conexão real de carteira, por isso mostram a carteira simulada anterior.

| Vídeo | Assistir | Roteiro (EN e pt-BR) | Legendas |
| --- | --- | --- | --- |
| Pitch (~2:45) | [YouTube](https://www.youtube.com/watch?v=ev8Xz9rm4Nk) | [pitch-video-script.md](videos/pitch-video-script.md) | [EN](videos/pitch-video-en.srt) · [pt-BR](videos/pitch-video-pt-BR.srt) |
| Demo (~2:45) | [YouTube](https://www.youtube.com/watch?v=Un_GRtISO6M) | [demo-video-script.md](videos/demo-video-script.md) | [EN](videos/demo-video-en.srt) · [pt-BR](videos/demo-video-pt-BR.srt) |

### Rodar localmente

**Com Docker (recomendado).** Você só precisa do [Docker](https://docs.docker.com/get-docker/) com Compose; não é preciso ter Node.js. Rode na raiz do repositório:

```bash
# Uma vez: copie as configurações e defina o POSTGRES_PASSWORD (longo e aleatório) no pinata_back/.env
cp pinata_back/.env.example pinata_back/.env
cp pinata_front/.env.example pinata_front/.env

# Backend: PostgreSQL, a API e o crank (veja a pinata_back/README.md)
docker compose --profile api up --build -d db api crank

# Build de produção do app
docker compose up --build        # adicione -d para rodar em segundo plano

# Servidor de desenvolvimento com hot reload
docker compose --profile dev watch
```

| Comando | O que faz |
| --- | --- |
| `docker compose up --build` | Gera a imagem de produção (serviço `front`) e serve o app |
| `docker compose --profile dev watch` | Roda o `next dev` num container (serviço `front-dev`) e sincroniza cada arquivo que você salva |
| `docker compose logs -f` | Acompanha os logs dos serviços em execução |
| `docker compose down` | Para e remove os containers |

Os dois serviços usam a porta 3000, então rode um de cada vez. Se a sua instalação do Docker tiver só o Compose avulso, use `docker-compose` no lugar de `docker compose`. No modo de desenvolvimento, uma mudança no `package.json` ou no `package-lock.json` gera a imagem de novo automaticamente.

**Sem Docker.** Requer Node.js 20.9 ou superior:

```bash
cd pinata_front
npm install
npm run dev
```

Em qualquer um dos casos, abra http://localhost:3000 e entre com uma carteira Solana como a [Phantom](https://phantom.com/download), na Devnet. Para testar uma rodada completa da Piñata, siga o "Teste o fluxo completo" da [pinata_front](pinata_front/README.md). O card **Solana wallets** na home abre a página [`/wallets`](https://pinata-zeta.vercel.app/wallets), que lista as carteiras compatíveis, mostra quais o seu navegador tem e leva ao [Solana Faucet](https://faucet.solana.com) para pegar SOL de Devnet de graça.

## License

[MIT](LICENSE)
