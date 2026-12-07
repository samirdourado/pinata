# Pinata Backend

Backend for [Pinata](../README.md), in Rust:

- **On-chain program** (Rust, [Anchor](https://www.anchor-lang.com/)): the money side. It handles paid comment splits, the Piñata prize pools and their verifiable random draws.
- **API** (Rust, [Axum](https://github.com/tokio-rs/axum), PostgreSQL): the content side. It handles wallet sign-in, profiles, posts, comments, votes and Piñata pages, and checks every paid comment against its Solana transaction.
- **Crank** (Rust): the automation. It bursts full Piñatas, pays the winners and records them.
- **CLI** (Rust): admin commands to initialize the program, change its Config and show its state.

The design, business rules and decisions are in [docs/DESIGN.md](docs/DESIGN.md) (Portuguese).

[Português](#-português)

> [!NOTE]
> **Status: phase 5 of 5, on Devnet.** Everything runs on Devnet: program, API, crank and web app. The code is ready for mainnet (see [Going to mainnet](#going-to-mainnet)); only the launch is pending.

## 🇺🇸 English

### What the program does

- **Paid comments** (`pay_comment`): each payment is split 35% to the post author, 35% to the author's Piñata, 20% to the platform Piñata and 10% to the platform. Each comment is a ticket in both Piñatas; creators never get tickets in their own Piñata.
- **Creator Piñata** (`open_creator_pinata`): the creator picks a target and an early-burst minimum within the Config ranges. One active Piñata per creator, and a creator without one cannot receive comments.
- **Bursts** (`request_creator_draw`, `request_platform_draw`):
  - A creator Piñata bursts at 100% of its target (anyone can trigger it) or from the creator's minimum (only the owner).
  - The platform Piñata bursts at 100%, or on the 1st of the month (Brasília time) from the Config minimum.
- **Verifiable draw** (`consume_randomness`): the [MagicBlock VRF](https://docs.magicblock.gg/pages/verifiable-randomness-functions-vrfs/introduction/solana-vrf) oracle delivers proven randomness. There is 1 winner for a creator Piñata and up to 3 distinct winners for the platform Piñata.
- **Payout** (`settle`): pays the winners and closes the Piñata. With no eligible tickets, half goes to the platform and half to the platform Piñata.
- **Config** (`initialize`, `update_config`): the split, minimum comment, target ranges, platform rules and timezone live on-chain. Only the program's upgrade authority can initialize it, and only the admin can change it.

### What the API does

- **Sign in with the wallet.**
  - There are no passwords. The wallet signs a message ([Sign In With Solana](https://github.com/phantom/sign-in-with-solana) format). The signature is free and moves no SOL.
  - The API checks the signature and opens a session in an HttpOnly cookie.
  - The first sign-in creates the account. The user then picks a username and name, and needs them to post.
- **Anyone comments by paying**, with or without an account:
  1. The API saves the comment as `pending` and returns the accounts the wallet needs to pay.
  2. After payment, the API reads the transaction from Solana and publishes the comment only if it paid for that exact comment, wallet, creator and amount.
- **The wallet is the commenter's identity.** If someone comments anonymously and later signs in with the same wallet, all their past comments show their profile.
- **Piñatas** are read live from the chain. Past winners come from the database, which the crank fills, because settled Piñata accounts are closed on-chain.

| Method and path | What it does |
| --- | --- |
| `POST /auth/nonce` · `POST /auth/verify` · `POST /auth/logout` | Wallet sign-in: get the message, send the signature, sign out |
| `GET /me` · `PATCH /me` | Signed-in account; set username, name and bio |
| `GET /users/{username}` · `GET /users/{username}/pinata` · `GET /users/{username}/comments` | Public profile; active Piñata, latest winners and the next round to open; latest comments paid by that wallet |
| `GET /posts?author=&before=&limit=` · `POST /posts` | Feed (newest first, paginated, with each post's 2 newest comments); new post |
| `GET /posts/{id}` · `POST /posts/{id}/vote` | Post with its comments; like (1), dislike (-1) or remove (0) |
| `POST /posts/{id}/comments` · `POST /comments/{id}/confirm` | Start a paid comment; confirm it with the transaction signature |
| `GET /pinatas/rules` · `GET /pinatas/platform` · `GET /pinatas/winners` | On-chain rules; platform Piñata; latest winners |

### What the crank does

Every 15 seconds (`CRANK_INTERVAL_SECONDS`) it reads every Piñata of the program and:

1. **pays** each drawn Piñata (`settle`) and records its winners in `pinata_winners`, with the payment transaction;
2. **bursts** each creator Piñata that reached 100% of its target;
3. **bursts** the platform Piñata at 100%, or on the 1st of the month from its minimum.

The program checks every rule again, so the crank cannot burst or pay anything the rules do not allow. Its wallet only pays transaction fees and the rent of the next platform round, returned when that round is settled.

### Layout

```text
Anchor.toml                  Anchor workspace (program id, build and test scripts)
keys/                        Keypairs: program, deploy/admin, crank (git-ignored, never commit them)
docs/DESIGN.md               Architecture, business rules and decisions
programs/pinata/src/
  lib.rs                     Instruction list
  instructions/              One file per instruction (+ vrf.rs, the shared VRF accounts)
  state/                     Accounts: Config, CreatorProfile, Pinata
  pda.rs, ix.rs              Account addresses and instructions for clients (CLI, crank, API, tests)
  draw.rs, calendar.rs       Winner selection and "1st of the month" (unit tested)
  events.rs, error.rs, constants.rs
programs/pinata/tests/       LiteSVM tests; fixtures/ has the MagicBlock VRF program dumped from Devnet
.env.example                 Settings of the database, the API and the crank (copy to .env)
api/                         HTTP API: migrations/ (database schema), src/
crank/                       Automation: its own service, or inside the API (RUN_CRANK=true)
cli/                         Admin CLI; config/ holds the Config for Devnet and a mainnet template
toolchain/Dockerfile         Build tools: the Anchor image plus Solana CLI 4.4 (SBPF v3)
Dockerfile                   Image of the Rust services (PACKAGE=pinata-api or pinata-crank)
```

### Build and test (Docker)

You only need Docker. Run these from the repository root:

```bash
docker compose run --rm anchor anchor run build      # program for SBPF v3 -> target/deploy/pinata.so
docker compose run --rm anchor anchor run test       # build + unit tests + LiteSVM tests
docker compose run --rm anchor bash                  # shell with every tool
```

- The `anchor` service builds `toolchain/Dockerfile`: the official `solanafoundation/anchor:v1.0.2` image plus **Solana CLI 4.4.2**. Devnet and mainnet only accept new deploys of **SBPF v3** programs, and only Solana CLI 4.x can build them. Plain `anchor build` in this image still produces SBPF v0: use `anchor run build`.
- The first build downloads several GB and compiles every dependency, so it takes a while. `target/`, the Cargo caches and the Solana platform-tools live in Docker volumes, which keeps later builds fast.
- The program keypair in `keys/` defines the program address (`CThrD6V4TBegostJqwo9PvGVRZnEUkDba5mNDxv5toN8`). Back up the whole `keys/` folder: without the program keypair, the program cannot be deployed at the same address.

### Run the services (Docker)

```bash
cp pinata_back/.env.example pinata_back/.env   # once: then set POSTGRES_PASSWORD (long, random)
docker compose --profile api up --build -d db api crank   # PostgreSQL + API + crank
docker compose logs -f crank    # what the automation is doing
docker compose --profile api down                         # stop (the data stays in the pinata-db volume)
```

- **The API applies the database migrations when it starts.** The database starts empty: everything is created through the app.
- **The API is private.** Browsers never call it: the web app's server forwards `/api/...` to it (`pinata_front/app/api/[...path]/route.ts`), so its address is not in the browser code, it has no CORS, and its port only listens on this machine (`127.0.0.1:8080`). On a server, expose only the web app.
- **One settings file for the backend:** `pinata_back/.env` is read by Docker Compose (the database container is created with its `POSTGRES_*` values) and by `cargo run` on this machine. The API and the crank connect with the same `POSTGRES_*` values; `DATABASE_HOST`/`DATABASE_PORT` say where the database is (`localhost:5433` from this machine; `compose.yaml` sets `db:5432` inside Docker).
- **The database restarts by itself** with Docker (`restart: unless-stopped`). If DBeaver says "Connection refused", check that `pinata-db` is up: `docker compose ps`.
- **The crank's keypair** (`keys/crank-keypair.json`) is mounted as a Compose secret at run time, never built into an image. The container runs as an unprivileged user, so the file must be readable (`chmod 644`); on a shared server, keep it in a folder only the deploy user can open.

### Secrets

| Secret | Where it lives | Never |
| --- | --- | --- |
| Database password | `pinata_back/.env` (`POSTGRES_PASSWORD`), git-ignored | in `compose.yaml`, in code, in the web app |
| RPC URL with an API key | `pinata_back/.env` (`SOLANA_RPC_URL`, server side) | in `NEXT_PUBLIC_*` variables, which end up in the browser |
| Keypairs: program, admin, crank | `keys/` (git-ignored, excluded from Docker images by `.dockerignore`) | in Git, in images, in chat or logs |
| Platform wallet | its owner's wallet (hardware wallet or multisig on mainnet) | on any server: the program only needs its address |

The web app's settings are in `pinata_front/.env` (template `pinata_front/.env.example`): `API_URL` stays on the app's server; `NEXT_PUBLIC_SOLANA_CLUSTER` (the network) is compiled into the app and anyone can read it, which is fine: it is not a secret. The browser uses the network's public RPC; a paid RPC (`SOLANA_RPC_URL`) is only used by the API and the crank, so its key never reaches the browser. The database listens on `127.0.0.1:5433` only. To browse it (DBeaver, pgAdmin, psql), connect to `localhost`, port `5433`, database and user `pinata`, password = `POSTGRES_PASSWORD` from `pinata_back/.env`.

### Admin CLI

```bash
docker compose run --rm anchor cargo run -q -p pinata-cli -- status
docker compose run --rm anchor cargo run -q -p pinata-cli -- update-config cli/config/devnet.json
docker compose run --rm anchor cargo run -q -p pinata-cli -- --url <rpc> --keypair <file> init <config.json>
```

The Config files (`cli/config/`) hold amounts in lamports (1 SOL = 1,000,000,000) and percentages in basis points (10,000 = 100%). The program validates them again. `update-config` changes the rules for Piñatas opened afterwards; open ones keep their own target and minimum.

### Devnet

| What | Address |
| --- | --- |
| Program | [`CThrD6V4TBegostJqwo9PvGVRZnEUkDba5mNDxv5toN8`](https://solscan.io/account/CThrD6V4TBegostJqwo9PvGVRZnEUkDba5mNDxv5toN8?cluster=devnet) |
| Admin and upgrade authority (`keys/deploy-keypair.json`) | `DFmPPpaVFRdf3ewjy47HD2kMzzX4pEYjQscfqvbagdqb` |
| Crank (`keys/crank-keypair.json`) | `F8tXNkjJNthES7ucWrPsEnFCC4eknRGEHxs5maTbdRCr` |
| Platform wallet | `BHC69pYbBMppUc9xc4QLMCbiPm9W7EMstYSr3gPJ3Bin` |
| Config | `9hjHx23ZqsLwezgNBB14XVThbBrbYTLVyqTSUPhuJqZL` |

The Devnet Config (`cli/config/devnet.json`) uses the agreed rules with small amounts: minimum comment 0.005 SOL, creator targets from 0.01 SOL, platform Piñata target 0.1 SOL.

```bash
# upgrade the program after a change (keeps the address)
docker compose run --rm anchor bash -c "anchor run build && solana program deploy target/deploy/pinata.so --program-id keys/pinata-program-keypair.json --keypair keys/deploy-keypair.json --url devnet"
```

An upgrade needs the program's size in SOL for a temporary buffer (about 2.4 SOL), returned at the end. If a deploy fails, run `solana program close --buffers` with the same keypair to get that SOL back.

### Hosting: Vercel, Render and Neon

The web app runs on Vercel, the API on Render (free web service), and the database on Neon. The crank runs inside the API (`RUN_CRANK=true`), so it needs no second service: Render's Background Workers have no free plan. The settings are the same variables as in `.env`, typed into each dashboard.

- **Neon:** copy the **direct** connection string (host without `-pooler`): the API's migrations take a session lock that a pooled connection does not keep. It already ends in `?sslmode=require`; the API and the crank connect over TLS.
- **Render, API** (Web Service, Docker, free instance): Root Directory empty, Dockerfile Path `pinata_back/Dockerfile`, Docker Build Context Directory `pinata_back`, health check path `/health`. With the build context left at the repository root, the build fails with "could not find `Cargo.toml` in `/app`".
- **cron-job.org** (free): a job that opens `https://<the API's Render address>/health` every 10 minutes, so the free web service, and the crank inside it, never sleeps. `/health` needs no key. Render's free plan gives 750 hours a month, enough for one service always on.
- **Vercel:** root directory `pinata_front`. Redeploy after changing a variable: `NEXT_PUBLIC_SOLANA_CLUSTER` is compiled in.

| Variable | API (Render) | Web app (Vercel) |
| --- | --- | --- |
| `DATABASE_URL` | Neon connection string | |
| `SOLANA_CLUSTER` | `devnet` | |
| `SOLANA_RPC_URL` | Devnet RPC (dedicated on mainnet) | |
| `FRONTEND_ORIGIN` | the app's address, e.g. `https://pinata-zeta.vercel.app` | |
| `COOKIE_SECURE` | `true` | |
| `API_PROXY_KEY` | long random value | the same value |
| `RUN_CRANK` | `true` | |
| `CRANK_KEYPAIR` | the content of `keys/crank-keypair.json` (the `[12,34,...]` array) | |
| `API_URL` | | the API's Render address, e.g. `https://pinata-api.onrender.com` |
| `NEXT_PUBLIC_SOLANA_CLUSTER` | | `devnet` |

- **`API_PROXY_KEY`** protects the API on its public Render address: without the key it answers `403` (except `/health`). Only Vercel's server knows it; the browser never sees it or the API's address.
- **`FRONTEND_ORIGIN`** must be the exact address users open: it is the domain in the sign-in message, and the wallet compares it with the page. Vercel preview URLs have other addresses, so sign-in there shows a domain warning.
- Do not set `PORT` or `BIND_ADDR` on Render: it chooses the port and the API reads `PORT`.
- **`CRANK_KEYPAIR`** is the crank wallet's secret key: it only goes in Render's environment. Instead, a **Secret File** `crank-keypair.json` with `CRANK_KEYPAIR_PATH=/etc/secrets/crank-keypair.json` also works. If the keypair is missing or invalid, the API does not start, and the log says why.
- Render's free web services sleep after 15 minutes without traffic, and the first request afterwards takes about a minute: the cron-job.org ping prevents it. Even asleep, the API wakes as soon as someone opens the app, and the dashboard polls it while a Piñata is drawing, so `settle` still runs within seconds.
- On a paid plan, the crank can run as its own Background Worker instead: same Dockerfile with `PACKAGE=pinata-crank` (Render passes variables to the build), its `DATABASE_URL`, `SOLANA_RPC_URL` and keypair, and no `RUN_CRANK` on the API.

### Going to mainnet

The code is the same on both networks: only the settings change. The MagicBlock VRF program and oracle queue exist on mainnet at the same addresses.

1. **New wallets**, never reused from Devnet:
   - deploy/admin and upgrade authority: a hardware wallet or a multisig (for example Squads) is recommended;
   - platform wallet: a hardware wallet or a multisig;
   - crank: a new keypair in `keys/`, funded with a little SOL for fees.
2. **SOL for the deploy:** about 2.4 SOL of rent for the program account (refundable if the program is ever closed), plus as much again temporarily for the upload buffer, plus fees.
3. **Deploy and initialize, in this order**, with the same admin key (the program only lets its upgrade authority initialize):
   ```bash
   docker compose run --rm anchor bash -c "anchor run build && solana program deploy target/deploy/pinata.so --program-id keys/pinata-program-keypair.json --keypair <admin> --url mainnet-beta"
   cp cli/config/mainnet.example.json cli/config/mainnet.json   # set platform_wallet and review every value
   docker compose run --rm anchor cargo run -q -p pinata-cli -- --url <mainnet rpc> --keypair <admin> init cli/config/mainnet.json
   ```
4. **`pinata_back/.env`** on the server: `SOLANA_CLUSTER=mainnet`, `SOLANA_RPC_URL` from a dedicated RPC provider (the public one limits requests and blocks the crank's account scan), `FRONTEND_ORIGIN` with the real domain, `COOKIE_SECURE=true` (HTTPS) and a new `POSTGRES_PASSWORD`. **`pinata_front/.env`:** `NEXT_PUBLIC_SOLANA_CLUSTER=mainnet`. The API stays private: the app reaches it as `api:8080` inside Docker.
5. **Rebuild the web app** (`docker compose up --build -d front`): the network is compiled into it.

---

## 🇧🇷 Português

Backend do [Pinata](../README.md), em Rust:

- **Programa on-chain** (Rust, [Anchor](https://www.anchor-lang.com/)): a parte de dinheiro. Cuida da divisão dos comentários pagos, dos prêmios das Piñatas e dos sorteios verificáveis.
- **API** (Rust, [Axum](https://github.com/tokio-rs/axum), PostgreSQL): a parte de conteúdo. Cuida do login com a carteira, dos perfis, posts, comentários, votos e páginas das Piñatas, e confere cada comentário pago contra a transação dele na Solana.
- **Crank** (Rust): a automação. Estoura as Piñatas cheias, paga os vencedores e os registra.
- **CLI** (Rust): comandos de administração para inicializar o programa, alterar a Config e ver o estado.

O desenho, as regras de negócio e as decisões estão em [docs/DESIGN.md](docs/DESIGN.md).

> [!NOTE]
> **Status: fase 5 de 5, na Devnet.** Tudo roda na Devnet: programa, API, crank e app. O código está pronto para a mainnet (veja [Indo para a mainnet](#indo-para-a-mainnet)); só falta o lançamento.

### O que o programa faz

- **Comentários pagos** (`pay_comment`): cada pagamento é dividido em 35% para o autor do post, 35% para a Piñata do autor, 20% para a Piñata da plataforma e 10% para a plataforma. Cada comentário vira um bilhete nas duas Piñatas; o criador nunca ganha bilhete na própria Piñata.
- **Piñata do criador** (`open_creator_pinata`): o criador escolhe a meta e o mínimo para estourar dentro das faixas da Config. Uma Piñata ativa por criador, e criador sem Piñata não recebe comentários.
- **Estouros** (`request_creator_draw`, `request_platform_draw`):
  - A Piñata do criador estoura em 100% da meta (qualquer um pode disparar) ou a partir do mínimo do criador (só o dono).
  - A Piñata da plataforma estoura em 100% ou no dia 1º do mês (horário de Brasília) a partir do mínimo da Config.
- **Sorteio verificável** (`consume_randomness`): o oráculo [VRF da MagicBlock](https://docs.magicblock.gg/pages/verifiable-randomness-functions-vrfs/introduction/solana-vrf) entrega aleatoriedade com prova. São 1 vencedor na Piñata do criador e até 3 vencedores distintos na da plataforma.
- **Pagamento** (`settle`): paga os vencedores e fecha a Piñata. Sem bilhetes válidos, metade vai para a plataforma e metade para a Piñata da plataforma.
- **Config** (`initialize`, `update_config`): a divisão, o comentário mínimo, as faixas de meta, as regras da plataforma e o fuso horário ficam on-chain. Só a *upgrade authority* do programa pode inicializá-lo, e só o admin pode alterar a Config.

### O que a API faz

- **Login com a carteira.**
  - Não há senha. A carteira assina uma mensagem (formato [Sign In With Solana](https://github.com/phantom/sign-in-with-solana)). A assinatura é grátis e não move SOL.
  - A API confere a assinatura e abre uma sessão num cookie HttpOnly.
  - O primeiro login cria a conta. Depois a pessoa escolhe nome de usuário e nome, que são necessários para postar.
- **Qualquer pessoa comenta pagando**, com ou sem conta:
  1. A API guarda o comentário como `pending` e devolve as contas de que a carteira precisa para pagar.
  2. Depois do pagamento, a API lê a transação na Solana e só publica o comentário se ela pagou exatamente aquele comentário, com aquela carteira, aquele criador e aquele valor.
- **A carteira é a identidade de quem comenta.** Se alguém comenta anônimo e depois entra com a mesma carteira, todos os comentários antigos passam a mostrar o perfil.
- **As Piñatas** são lidas ao vivo da blockchain. Os vencedores antigos vêm do banco, preenchido pelo crank, porque a conta de uma Piñata paga é fechada on-chain.

| Método e caminho | O que faz |
| --- | --- |
| `POST /auth/nonce` · `POST /auth/verify` · `POST /auth/logout` | Login com a carteira: pegar a mensagem, enviar a assinatura, sair |
| `GET /me` · `PATCH /me` | Conta logada; definir usuário, nome e bio |
| `GET /users/{username}` · `GET /users/{username}/pinata` · `GET /users/{username}/comments` | Perfil público; Piñata ativa, últimos vencedores e a próxima rodada a abrir; últimos comentários pagos por aquela carteira |
| `GET /posts?author=&before=&limit=` · `POST /posts` | Feed (mais novos primeiro, paginado, com os 2 comentários mais novos de cada post); novo post |
| `GET /posts/{id}` · `POST /posts/{id}/vote` | Post com os comentários; curtir (1), não curtir (-1) ou remover (0) |
| `POST /posts/{id}/comments` · `POST /comments/{id}/confirm` | Iniciar um comentário pago; confirmar com a assinatura da transação |
| `GET /pinatas/rules` · `GET /pinatas/platform` · `GET /pinatas/winners` | Regras on-chain; Piñata da plataforma; últimos vencedores |

### O que o crank faz

A cada 15 segundos (`CRANK_INTERVAL_SECONDS`), ele lê todas as Piñatas do programa e:

1. **paga** cada Piñata já sorteada (`settle`) e registra os vencedores em `pinata_winners`, com a transação do pagamento;
2. **estoura** cada Piñata de criador que chegou a 100% da meta;
3. **estoura** a Piñata da plataforma em 100%, ou no dia 1º do mês a partir do mínimo.

O programa confere todas as regras de novo, então o crank não consegue estourar nem pagar nada fora delas. A carteira dele só paga as taxas das transações e o rent da próxima rodada da plataforma, devolvido quando essa rodada é paga.

### Estrutura

```text
Anchor.toml                  Workspace do Anchor (id do programa, scripts de build e de teste)
keys/                        Chaves: programa, deploy/admin, crank (fora do Git, nunca faça commit)
docs/DESIGN.md               Arquitetura, regras de negócio e decisões
programs/pinata/src/
  lib.rs                     Lista de instruções
  instructions/              Um arquivo por instrução (+ vrf.rs, as contas da VRF)
  state/                     Contas: Config, CreatorProfile, Pinata
  pda.rs, ix.rs              Endereços das contas e instruções para os clientes (CLI, crank, API, testes)
  draw.rs, calendar.rs       Sorteio dos vencedores e "dia 1º do mês" (com testes unitários)
  events.rs, error.rs, constants.rs
programs/pinata/tests/       Testes com LiteSVM; fixtures/ tem o programa VRF da MagicBlock copiado da Devnet
.env.example                 Configurações do banco, da API e do crank (copie para .env)
api/                         API HTTP: migrations/ (esquema do banco), src/
crank/                       Automação: serviço próprio, ou dentro da API (RUN_CRANK=true)
cli/                         CLI de administração; config/ tem a Config da Devnet e um modelo para a mainnet
toolchain/Dockerfile         Ferramentas de build: a imagem do Anchor mais o Solana CLI 4.4 (SBPF v3)
Dockerfile                   Imagem dos serviços Rust (PACKAGE=pinata-api ou pinata-crank)
```

### Compilar e testar (Docker)

Você só precisa do Docker. Rode na raiz do repositório:

```bash
docker compose run --rm anchor anchor run build      # programa em SBPF v3 -> target/deploy/pinata.so
docker compose run --rm anchor anchor run test       # build + testes unitários + testes com LiteSVM
docker compose run --rm anchor bash                  # terminal com todas as ferramentas
```

- O serviço `anchor` constrói o `toolchain/Dockerfile`: a imagem oficial `solanafoundation/anchor:v1.0.2` mais o **Solana CLI 4.4.2**. A Devnet e a mainnet só aceitam deploys novos de programas em **SBPF v3**, e só o Solana CLI 4.x consegue compilá-los. O `anchor build` puro, nesta imagem, ainda gera SBPF v0: use `anchor run build`.
- O primeiro build baixa vários GB e compila todas as dependências, então demora. A `target/`, os caches do Cargo e as platform-tools da Solana ficam em volumes do Docker, o que deixa os builds seguintes rápidos.
- A chave do programa em `keys/` define o endereço do programa (`CThrD6V4TBegostJqwo9PvGVRZnEUkDba5mNDxv5toN8`). Guarde um backup da pasta `keys/` inteira: sem a chave do programa, não dá para publicá-lo no mesmo endereço.

### Rodar os serviços (Docker)

```bash
cp pinata_back/.env.example pinata_back/.env   # uma vez: depois defina o POSTGRES_PASSWORD (longo e aleatório)
docker compose --profile api up --build -d db api crank   # PostgreSQL + API + crank
docker compose logs -f crank    # o que a automação está fazendo
docker compose --profile api down                         # para tudo (os dados ficam no volume pinata-db)
```

- **A API aplica as migrations do banco quando inicia.** O banco começa vazio: tudo é criado pelo app.
- **A API é privada.** O navegador nunca a chama: o servidor do app repassa `/api/...` para ela (`pinata_front/app/api/[...path]/route.ts`). Assim, o endereço dela não aparece no código do navegador, ela não tem CORS e a porta só escuta nesta máquina (`127.0.0.1:8080`). Num servidor, exponha só o app.
- **Um arquivo de configurações para o backend:** o `pinata_back/.env` é lido pelo Docker Compose (o container do banco é criado com os valores `POSTGRES_*` dele) e pelo `cargo run` na sua máquina. A API e o crank conectam com os mesmos `POSTGRES_*`; `DATABASE_HOST`/`DATABASE_PORT` dizem onde o banco está (`localhost:5433` a partir da sua máquina; dentro do Docker, o `compose.yaml` usa `db:5432`).
- **O banco volta sozinho** junto com o Docker (`restart: unless-stopped`). Se o DBeaver disser "Connection refused", confira se o `pinata-db` está de pé: `docker compose ps`.
- **A chave do crank** (`keys/crank-keypair.json`) é montada como *secret* do Compose na hora de rodar, nunca dentro de uma imagem. O container roda com um usuário sem privilégios, então o arquivo precisa ser legível (`chmod 644`); num servidor compartilhado, deixe-o numa pasta que só o usuário do deploy abre.

### Segredos

| Segredo | Onde fica | Nunca |
| --- | --- | --- |
| Senha do banco | `pinata_back/.env` (`POSTGRES_PASSWORD`), fora do Git | no `compose.yaml`, no código, no app |
| URL do RPC com chave de API | `pinata_back/.env` (`SOLANA_RPC_URL`, lado do servidor) | em variáveis `NEXT_PUBLIC_*`, que vão para o navegador |
| Chaves: programa, admin, crank | `keys/` (fora do Git e fora das imagens Docker, pelo `.dockerignore`) | no Git, em imagens, no chat ou em logs |
| Carteira da plataforma | a carteira do dono (carteira de hardware ou multisig na mainnet) | em qualquer servidor: o programa só precisa do endereço |

As configurações do app ficam no `pinata_front/.env` (modelo `pinata_front/.env.example`): o `API_URL` fica no servidor do app; o `NEXT_PUBLIC_SOLANA_CLUSTER` (a rede) é compilado dentro do app e qualquer pessoa pode lê-lo, o que não é problema: não é segredo. O navegador usa o RPC público da rede; um RPC pago (`SOLANA_RPC_URL`) só é usado pela API e pelo crank, então a chave dele nunca chega ao navegador. O banco só aceita conexões em `127.0.0.1:5433`. Para vê-lo (DBeaver, pgAdmin, psql), conecte em `localhost`, porta `5433`, banco e usuário `pinata`, senha = `POSTGRES_PASSWORD` do `pinata_back/.env`.

### CLI de administração

```bash
docker compose run --rm anchor cargo run -q -p pinata-cli -- status
docker compose run --rm anchor cargo run -q -p pinata-cli -- update-config cli/config/devnet.json
docker compose run --rm anchor cargo run -q -p pinata-cli -- --url <rpc> --keypair <arquivo> init <config.json>
```

Os arquivos de Config (`cli/config/`) guardam valores em lamports (1 SOL = 1.000.000.000) e porcentagens em pontos-base (10.000 = 100%). O programa os valida de novo. O `update-config` muda as regras das Piñatas abertas depois; as já abertas mantêm a meta e o mínimo delas.

### Devnet

| O quê | Endereço |
| --- | --- |
| Programa | [`CThrD6V4TBegostJqwo9PvGVRZnEUkDba5mNDxv5toN8`](https://solscan.io/account/CThrD6V4TBegostJqwo9PvGVRZnEUkDba5mNDxv5toN8?cluster=devnet) |
| Admin e upgrade authority (`keys/deploy-keypair.json`) | `DFmPPpaVFRdf3ewjy47HD2kMzzX4pEYjQscfqvbagdqb` |
| Crank (`keys/crank-keypair.json`) | `F8tXNkjJNthES7ucWrPsEnFCC4eknRGEHxs5maTbdRCr` |
| Carteira da plataforma | `BHC69pYbBMppUc9xc4QLMCbiPm9W7EMstYSr3gPJ3Bin` |
| Config | `9hjHx23ZqsLwezgNBB14XVThbBrbYTLVyqTSUPhuJqZL` |

A Config da Devnet (`cli/config/devnet.json`) usa as regras combinadas com valores pequenos: comentário mínimo de 0,005 SOL, metas de criador a partir de 0,01 SOL e meta da Piñata da plataforma de 0,1 SOL.

```bash
# atualiza o programa depois de uma mudança (mantém o endereço)
docker compose run --rm anchor bash -c "anchor run build && solana program deploy target/deploy/pinata.so --program-id keys/pinata-program-keypair.json --keypair keys/deploy-keypair.json --url devnet"
```

Uma atualização precisa, temporariamente, do tamanho do programa em SOL para o *buffer* (uns 2,4 SOL), devolvido no fim. Se um deploy falhar, rode `solana program close --buffers` com a mesma chave para recuperar esse SOL.

### Hospedagem: Vercel, Render e Neon

O app roda na Vercel, a API no Render (web service grátis), e o banco no Neon. O crank roda dentro da API (`RUN_CRANK=true`), então não precisa de um segundo serviço: os Background Workers do Render não têm plano grátis. As configurações são as mesmas variáveis do `.env`, digitadas no painel de cada um.

- **Neon:** copie a connection string **direta** (host sem `-pooler`): as migrations da API usam uma trava de sessão que a conexão com pooler não mantém. Ela já termina em `?sslmode=require`; a API e o crank conectam com TLS.
- **Render, API** (Web Service, Docker, instância grátis): Root Directory vazio, Dockerfile Path `pinata_back/Dockerfile`, Docker Build Context Directory `pinata_back`, health check em `/health`. Com o contexto de build na raiz do repositório, o build falha com "could not find `Cargo.toml` in `/app`".
- **cron-job.org** (grátis): um job que abre `https://<endereço da API no Render>/health` a cada 10 minutos, para o web service grátis, e o crank dentro dele, nunca dormir. O `/health` não pede chave. O plano grátis do Render dá 750 horas por mês, o suficiente para um serviço sempre ligado.
- **Vercel:** diretório raiz `pinata_front`. Faça um novo deploy depois de mudar uma variável: o `NEXT_PUBLIC_SOLANA_CLUSTER` é compilado no app.

| Variável | API (Render) | App (Vercel) |
| --- | --- | --- |
| `DATABASE_URL` | connection string do Neon | |
| `SOLANA_CLUSTER` | `devnet` | |
| `SOLANA_RPC_URL` | RPC da Devnet (dedicado na mainnet) | |
| `FRONTEND_ORIGIN` | o endereço do app, ex.: `https://pinata-zeta.vercel.app` | |
| `COOKIE_SECURE` | `true` | |
| `API_PROXY_KEY` | valor aleatório e longo | o mesmo valor |
| `RUN_CRANK` | `true` | |
| `CRANK_KEYPAIR` | o conteúdo de `keys/crank-keypair.json` (o array `[12,34,...]`) | |
| `API_URL` | | o endereço da API no Render, ex.: `https://pinata-api.onrender.com` |
| `NEXT_PUBLIC_SOLANA_CLUSTER` | | `devnet` |

- **`API_PROXY_KEY`** protege a API no endereço público do Render: sem a chave, ela responde `403` (menos o `/health`). Só o servidor da Vercel a conhece; o navegador nunca vê a chave nem o endereço da API.
- **`FRONTEND_ORIGIN`** precisa ser exatamente o endereço que as pessoas abrem: é o domínio da mensagem de login, e a carteira o compara com a página. As URLs de preview da Vercel têm outros endereços, então o login nelas mostra um aviso de domínio.
- Não defina `PORT` nem `BIND_ADDR` no Render: ele escolhe a porta, e a API lê o `PORT`.
- **`CRANK_KEYPAIR`** é a chave secreta da carteira do crank: só vai no ambiente do Render. Como alternativa, funciona um **Secret File** `crank-keypair.json` com `CRANK_KEYPAIR_PATH=/etc/secrets/crank-keypair.json`. Se a chave faltar ou for inválida, a API não sobe, e o log diz o motivo.
- No plano grátis do Render, o web service dorme depois de 15 minutos sem acesso, e o primeiro pedido seguinte demora cerca de um minuto: o ping do cron-job.org evita isso. Mesmo dormindo, a API acorda assim que alguém abre o app, e o dashboard a consulta enquanto a Piñata está em sorteio, então o `settle` continua saindo em segundos.
- Num plano pago, o crank pode rodar como Background Worker próprio: mesmo Dockerfile com `PACKAGE=pinata-crank` (o Render passa as variáveis para o build), com `DATABASE_URL`, `SOLANA_RPC_URL` e a chave, e sem `RUN_CRANK` na API.

### Indo para a mainnet

O código é o mesmo nas duas redes: só as configurações mudam. O programa VRF e a fila do oráculo da MagicBlock existem na mainnet nos mesmos endereços.

1. **Carteiras novas**, nunca reaproveitadas da Devnet:
   - deploy/admin e upgrade authority: recomendada uma carteira de hardware ou uma multisig (por exemplo, Squads);
   - carteira da plataforma: carteira de hardware ou multisig;
   - crank: uma chave nova em `keys/`, com um pouco de SOL para as taxas.
2. **SOL para o deploy:** uns 2,4 SOL de rent da conta do programa (devolvidos se o programa for fechado um dia), mais o mesmo valor temporariamente para o buffer do upload, mais as taxas.
3. **Deploy e inicialização, nessa ordem**, com a mesma chave de admin (o programa só deixa a *upgrade authority* inicializar):
   ```bash
   docker compose run --rm anchor bash -c "anchor run build && solana program deploy target/deploy/pinata.so --program-id keys/pinata-program-keypair.json --keypair <admin> --url mainnet-beta"
   cp cli/config/mainnet.example.json cli/config/mainnet.json   # defina o platform_wallet e revise cada valor
   docker compose run --rm anchor cargo run -q -p pinata-cli -- --url <rpc da mainnet> --keypair <admin> init cli/config/mainnet.json
   ```
4. **`pinata_back/.env`** no servidor: `SOLANA_CLUSTER=mainnet`, `SOLANA_RPC_URL` de um provedor de RPC dedicado (o público limita as requisições e bloqueia a varredura de contas do crank), `FRONTEND_ORIGIN` com o domínio real, `COOKIE_SECURE=true` (HTTPS) e um `POSTGRES_PASSWORD` novo. **`pinata_front/.env`:** `NEXT_PUBLIC_SOLANA_CLUSTER=mainnet`. A API continua privada: o app a acessa como `api:8080` dentro do Docker.
5. **Reconstrua o app** (`docker compose up --build -d front`): a rede é compilada dentro dele.
