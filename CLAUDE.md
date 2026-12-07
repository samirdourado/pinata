# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Pinata is a hackathon prototype of a Solana SocialFi app: posting is free, comments carry a small SOL fee, and 35% of each fee fills the post author's "Creator Piñata" prize pool on Solana. The frontend signs in with a Solana wallet (Devnet), reads posts, comments, votes, profiles and Piñatas from the API in `pinata_back/api`, and pays comments for real with a `pay_comment` transaction to the on-chain program. Creators open and burst their Piñata from the dashboard with real transactions; the crank (`pinata_back/crank`) bursts full Piñatas, pays the winners and records them. It runs on Devnet, and the code is ready for mainnet (only settings change: `pinata_back/README.md`, "Going to mainnet"). The READMEs are bilingual (English and pt-BR); keep both language sections in sync when you edit them.

- `pinata_front/`: the Next.js app (everything that runs), with its `Dockerfile`
- `pinata_back/`: Cargo workspace (all 5 phases done, on Devnet). Design and business rules: `pinata_back/docs/DESIGN.md` (pt-BR).
  - `programs/pinata`: the Solana program in Rust/Anchor, deployed to Devnet and tested with a real VRF draw.
  - `api`: the HTTP API (Axum, SQLx, PostgreSQL).
  - `crank`: the automation (bursts, `settle`, `pinata_winners`). The logic is a library (`crank/src/lib.rs`, `Crank::from_env` + `run`), used by its own binary and by the API when `RUN_CRANK=true`.
  - `cli`: admin commands (`init`, `update-config`, `status`); the Config values live in `cli/config/*.json`.
- `compose.yaml`: Docker Compose services for the frontend (production and dev), the API and PostgreSQL (profile `api`), and the Anchor toolchain (profile `tools`)
- `videos/`: Python tooling that drives the running app with Playwright and renders the pitch and demo MP4s

## Commands

Run from `pinata_front/`:

```bash
npm install
npm run dev      # http://localhost:3000
npm run build
npm run start
npm run lint     # ESLint (flat config, eslint-config-next)
```

There is no test suite. To check behaviour, run the app and follow the two-account flow in `pinata_front/README.md` ("Try the full flow").

Docker, from the repo root (`compose.yaml`, one file for the whole monorepo; each app has its own Dockerfile):

```bash
docker compose up --build              # service front (container pinata-front): production image, port 3000
docker compose --profile dev watch     # service front-dev (container pinata-front-dev): next dev, Compose Watch syncs edits in
docker compose down
```

- `pinata_front/Dockerfile` is multi-stage (`deps`, `dev`, `builder`, `runner`). `dev` and `builder` start `FROM deps` so `node_modules` is never copied between stages. `npm ci` uses a BuildKit cache mount. The runner copies `.next/standalone`, so `output: "standalone"` in `next.config.ts` must stay.
- The Dockerfile needs BuildKit (`RUN --mount`). If `docker compose` or `docker buildx` say "unknown command", Docker Desktop's plugin folder is missing from `~/.docker/config.json` (`cliPluginsExtraDirs`), and the standalone `docker-compose` falls back to the slow classic builder, which leaves randomly named containers behind.
- The base image is `node:24-alpine` because `package-lock.json` is written by npm 11. With npm 10 (Node 22 images), `npm ci` rejects the lock file over optional peers (`utf-8-validate`).
- `front-dev` deliberately uses Compose Watch instead of a bind mount. On Windows, Turbopack misses file events through bind mounts, and a mounted `next dev` with telemetry disabled rewrites `pinata_front/AGENTS.md` on the host.

Solana program (`pinata_back/`), through the `anchor` service (profile `tools`, built from `pinata_back/toolchain/Dockerfile`: the `solanafoundation/anchor:v1.0.2` image plus Solana CLI 4.4.2), from the repo root:

```bash
docker compose run --rm anchor anchor run build  # SBPF v3 -> target/deploy/pinata.so
docker compose run --rm anchor anchor run test   # anchor run build + cargo test (unit + LiteSVM)
docker compose run --rm anchor cargo test --test test_draws <name>   # one test
docker compose run --rm anchor cargo run -q -p pinata-cli -- status  # Devnet state (also: init / update-config <config.json>)
```

- Devnet: program `CThrD6V4…`, admin and upgrade authority `keys/deploy-keypair.json` (`DFmPPpaV…`), platform wallet `BHC69pYb…` (the user holds its key). Deploy and upgrade commands are in `pinata_back/README.md`. The crank's wallet is `keys/crank-keypair.json` (`F8tXNkjJ…`). Every keypair in `keys/` is a secret: generate new ones with `solana-keygen new --silent` so no seed phrase is printed.
- `programs/pinata/src/pda.rs` is the single source of account addresses, and `ix.rs` (host only) builds the instructions for the CLI and the crank.
- Devnet and mainnet only accept new deploys of SBPF v3 programs. Plain `anchor build` (Anchor CLI 1.0.2) produces SBPF v0, which the loader rejects with "Detected sbpf_version required by the executable which are not enabled": always build with `anchor run build` (`cargo build-sbf --arch v3`). Running v3 in tests needs LiteSVM 0.18, which needs Rust 1.98.1 (`rust-toolchain.toml`, and `pinata_back/Dockerfile` uses the same version) and the v4 `solana-account`/`solana-message`/`solana-transaction` crates.
- `initialize` requires the signer to be the program's upgrade authority (it reads the ProgramData account), so deploy first and initialize with the same key.

API (`pinata_back/api`), from the repo root:

```bash
docker compose --profile api up --build -d db api crank   # db (pinata-db, 127.0.0.1:5433) + api (pinata-api, port 8080) + crank (pinata-crank)
```

- Settings live next to each app (both git-ignored; there is no root `.env`, and `compose.yaml` holds no secrets and interpolates nothing):
  - `pinata_back/.env` (template `pinata_back/.env.example`): database, API and crank. Compose loads it with `env_file` into `db`, `api` and `crank`, and `cargo run` reads it on the host. The password is only `POSTGRES_PASSWORD`: the API and the crank build their connection from `POSTGRES_*` plus `DATABASE_HOST`/`DATABASE_PORT` (`localhost:5433` in the file, overridden to `db:5432` in `compose.yaml`). Locally there is no `DATABASE_URL`.
  - `pinata_front/.env` (template `pinata_front/.env.example`): `API_URL` (server only, read at request time; `compose.yaml` sets `http://api:8080`) and the public `NEXT_PUBLIC_SOLANA_CLUSTER`, which Next.js bakes in at build time (the only `NEXT_PUBLIC_*` value). `.dockerignore` lets `.env` into the build context; do not pass them as Docker `ARG`/`ENV`, because an empty process variable overrides `.env`.
  - `pinata_front/.env.local` (git-ignored, excluded from the Docker build context, loaded by `compose.yaml` with an optional `env_file`): server secrets of the app, i.e. `API_PROXY_KEY`. Never put a secret in `pinata_front/.env`: it is copied into the image.
  - Hosted (Vercel + Render + Neon): `DATABASE_URL` (Neon direct URL, `sslmode=require`; sqlx is built with `tls-rustls-ring-webpki`) wins over the `POSTGRES_*` parts. The API reads `PORT` unless `BIND_ADDR` is set. With `API_PROXY_KEY` set, the API answers 403 to any request without the `x-pinata-proxy-key` header except `/health`. On Render's free plan the crank runs inside the API (`RUN_CRANK=true`, wallet in `CRANK_KEYPAIR` as the keypair file's JSON content, or `CRANK_KEYPAIR_PATH`); a cron-job.org ping to `/health` keeps the service awake. Locally `RUN_CRANK` stays off because the `crank` container runs. The variable table is in `pinata_back/README.md` ("Hosting").
  - DBeaver: `localhost:5433`, database and user `pinata`, password = `POSTGRES_PASSWORD`. `db` has `restart: unless-stopped`, so it comes back after Docker restarts. Never print or commit these values.
- The `anchor` container reaches the database as `db` and the API as `api`.
- The crank's keypair is a Compose secret (`pinata_back/keys/crank-keypair.json`, mounted at `/run/secrets/crank_keypair`), never baked into an image. The service images run as `nobody`, so the file must be readable (`chmod 644`). `pinata_back/Dockerfile` builds both services (`ARG PACKAGE`).
- `SOLANA_CLUSTER` (`devnet` or `mainnet`) sets the sign-in message's chain id and, as `NEXT_PUBLIC_SOLANA_CLUSTER`, the frontend's network. `NEXT_PUBLIC_*` values are baked into the browser bundle at build time: addresses only, never secrets.
- Migrations live in `api/migrations/` and run when the API starts (`sqlx::migrate!`). SQLx refuses to start if an applied migration's bytes change, and `.gitattributes` pins `api/migrations/*.sql` to LF so Windows checkouts (`core.autocrlf`) do not turn them into CRLF. Never edit an applied migration: add a new file. Queries use the runtime `sqlx::query_as` (no compile-time `query!`), so building needs no database.
- Sign-in is the wallet only (no passwords). `/auth/nonce` returns a Sign In With Solana message, `/auth/verify` checks the ed25519 signature, and the session is an HttpOnly cookie (`pinata_session`) whose SHA-256 is stored. `FRONTEND_ORIGIN` is the domain written in that message. The API has no CORS and its port is bound to `127.0.0.1`: browsers never call it directly.
- Comments are keyed by the paying wallet (`commenter_wallet`), not by account. They link to profiles with `LEFT JOIN users ON users.wallet = comments.commenter_wallet`, so an anonymous commenter who signs in later sees their old comments under their profile.
- A comment is `pending` until `/comments/{id}/confirm`. `chain.rs` then fetches the transaction and matches the `pay_comment` instruction: comment id (UUID bytes), commenter, creator, creator Piñata and amount. The account positions follow the field order of `PayComment`, so reordering that struct breaks the check.
- There is no seed or demo data: the database starts empty and everything is created through the app. Migration `0002` drops the old `is_demo` column.

- `target/`, the Cargo caches and `~/.config/solana` are Docker volumes, not the host folder. The program keypair is `pinata_back/keys/pinata-program-keypair.json` (git-ignored, program id `CThrD6V4TBegostJqwo9PvGVRZnEUkDba5mNDxv5toN8`). `anchor run build` copies it into `target/deploy/`. Do not run `anchor keys sync` blindly: it rewrites the id from whatever keypair is in `target/deploy/`.
- The `anchor-lang` crate is 1.2.2 while the CLI is 1.0.2. Pinning `anchor-lang = "=1.0.2"` breaks the build, because its derive macros resolve to 1.2.x. VRF uses `ephemeral-vrf-sdk` 0.17.3 with explicit accounts (`instructions/vrf.rs`), not its `#[vrf]` macros.
- The LiteSVM tests load the real MagicBlock VRF program and oracle queue from `programs/pinata/tests/fixtures/` (dumped from Devnet). They run with sigverify off so `consume_randomness` can be signed as the scoped VRF identity PDA.
- `Pinata` accounts hold their prize as lamports above rent, with 32-byte tickets appended after the header (`Pinata::TICKETS_OFFSET`). `pay_comment` grows the account manually (`resize`) and sends the exact rent delta. Anchor's `realloc` constraint would take the rent from the prize.
- PowerShell pipes to `docker compose run` add a BOM and CRLF. To pass a multi-line script, base64-encode it and run `bash -c "echo <b64> | base64 -d | bash"`.

Video pipeline (Python 3.11, repo `.venv`). The app must be running (`npm run build && npm run start`, or `docker compose up --build`):

```bash
python -m pip install -r videos/requirements-video.txt
python videos/capture_app.py --url http://localhost:3000   # screenshots -> videos/rendered/
python videos/generate_demo_videos.py [pitch|demo] [--srt-only]
```

## Next.js version caveat

`pinata_front/AGENTS.md` (managed by `next dev`): this is Next.js 16.4 / React 19.3, and its APIs may differ from what you know. Before writing Next-specific code, read the relevant guide in `pinata_front/node_modules/next/dist/docs/`. Typed route helpers such as `LayoutProps<"/">` are in use. `next dev` re-adds the AGENTS.md blocks if you remove them, so leave that file alone.

## Architecture

**Two client-side stores in `utils/`, each a plain module-level singleton (not React state):**

- `authStore.ts`: the session, read from the API (`GET /me`), never stored in the browser. Wallet sign-in (`signInWithWallet`): `POST /auth/nonce`, the wallet's `signMessage`, then `POST /auth/verify` with the signature in base58. The API sets the HttpOnly `pinata_session` cookie. The snapshot is `{ user, pendingWallet, isReady }`: `user` is set only once the profile has a username and name; until then `pendingWallet` holds the signed-in wallet and `/login` shows the profile form (`PATCH /me`). The first `subscribeAuth` call loads the session, so the server snapshot and the first client render match. `profileUpdateSchema` (Zod) mirrors the API's rules.
- `apiClient.ts`: `apiRequest()` calls `/api/...` on the app's own origin and throws `ApiError` with the API's `{"error"}` message. `app/api/[...path]/route.ts` is a same-origin proxy: it forwards the method, query, body, `Cookie` and `Content-Type` to `API_URL` (server-side env, never in the bundle) and returns the body, `Content-Type` and `Set-Cookie`, so the session cookie is a first-party cookie of the app. Open the app at `FRONTEND_ORIGIN` (`http://localhost:3000`), the domain in the sign-in message.
- `socialStore.ts`: a cache of what the API returned: posts by id (shared by every view, so a vote or comment shows up everywhere), the feed order, posts per author, profiles, Piñata pages, comments per user and the on-chain rules. Nothing is stored in the browser. Loaders (`ensureFeed`, `ensurePost`, `ensureProfile`...) run once per key until `resetSocial()`, which `AuthProvider` calls when the account or its profile changes (votes are per account). API answers are mapped from snake_case to the `interface/` models; amounts stay in lamports. A feed post carries a preview of 2 comments (`recent_comments` from `GET /posts`); `ensurePost` loads all of them, and `withPosts` never replaces a full list with a preview.
- Paid comment (`addPaidComment`): `POST /posts/{id}/comments` returns the payment accounts, `utils/pinataProgram.ts` builds `pay_comment`, the wallet's `sendTransaction` sends it, and after confirmation `POST /comments/{id}/confirm` publishes it. The author's Piñata page is then dropped from the cache so it reloads.

**React bindings (`components/`):**

- `SocialProvider` is a pass-through wrapper. Its hooks (`useFeed`, `usePost`, `useAuthorPosts`, `useProfile`, `usePinataPage`, `useUserComments`, `useRules`) read `useSocialState()` (`useSyncExternalStore` with an empty server snapshot, so the first render is the loading state on both sides) and call the matching loader in an effect. Actions (`createPost`, `votePost`, `addPaidComment`) are imported from `socialStore.ts`.
- `useAuth()` follows the same pattern as `useSocialState()`: every caller reads the session with `useSyncExternalStore(subscribeAuth, getAuthSnapshot, getServerAuthSnapshot)`. The actions are `signIn` (signs with the connected wallet from `useWallet()`), `updateProfile` and `logout`. Do not move the session into React context: the Navbar sits in a Suspense boundary and hydrates after the provider, so a context value updated in between causes a hydration mismatch, while a direct `useSyncExternalStore` call gets the server snapshot during its own hydration. `getAuthSnapshot()` is cached in `authStore.ts` and reset by every session change. `AuthProvider` is a pass-through wrapper: it calls `resetSocial()` when the account or its profile changes, and it signs out when the connected wallet differs from the session's wallet, because the wallet is the account. There is no `/register`: the first sign-in creates the account. `WalletSignInButton` (navbar and `/login`) connects and signs in with one click: it selects the only detected Solana wallet, or opens `WalletModal` when there are several or none, and signs in once the wallet connects. A first sign-in goes to `/login` (`WalletSignIn`) to complete the profile.

- `pinataProgram.ts`: the program's instructions built by hand (no IDL): `pay_comment`, `open_creator_pinata`, `request_creator_draw` (`settle` is the crank's job). Data is Anchor's discriminator `sha256("global:<name>")[0..8]` followed by Borsh arguments (little endian); accounts follow the field order of each `#[derive(Accounts)]` struct (nested `VrfAccounts` flattened in place). PDAs use the seeds of `programs/pinata/src/pda.rs`. `sendAndConfirm` sends through the wallet adapter and waits for `confirmed`. If an instruction's accounts change in the program, update this file.

**Piñatas:** nothing is computed in the browser. `CreatorPinataStatus` shows the creator's open Piñata (prize, target, tickets, early-burst minimum) from `GET /users/{username}/pinata`, which the API reads from Solana. The minimum comment comes from the on-chain Config (`GET /pinatas/rules`). A post can only receive comments while its author has an open Piñata (the API answers 409 otherwise). On the dashboard, `CreatorPinataManager` runs the creator's round: Create Piñata (`open_creator_pinata`, round = the API's `next_round`), Burst Piñata (`request_creator_draw`, enabled from the early-burst minimum), then it polls every 3 s while the Piñata is `drawing` or `drawn`: the crank settles it seconds after the oracle draws and records the winners in `pinata_winners`, which frees the creator to open the next round. The home card (`PinataPoolCard`) shows the platform Piñata from `/pinatas/platform`, and the winner list comes from `/pinatas/winners`.

**No mock data:** everything shown comes from the API or Solana; `data/` only holds the supported wallet catalog.

**Solana wallet (`components/SolanaProvider`, `utils/solana.ts`):** `SolanaProvider` wraps the whole app (outermost in `app/layout.tsx`) with `ConnectionProvider` and `WalletProvider`. It passes no legacy adapters, so only Wallet Standard wallets that register a Solana account are detected; EVM-only wallets never appear. `autoConnect` is on, so `select(walletName)` triggers the connection, and errors arrive through `onError` and are exposed by `useWalletError()`. `useDetectedWallets()` returns an empty list until hydration (`useIsHydrated()` tells the two cases apart), because browser extensions are invisible on the server; reading `useWallet().wallets` directly in rendered output causes a hydration mismatch. `useWalletBalance()` reads the balance from the RPC and subscribes to account changes. The network comes from `NEXT_PUBLIC_SOLANA_CLUSTER` (devnet unless `mainnet`) and the browser always uses that network's public RPC (`utils/solana.ts`). There is deliberately no browser RPC variable: a paid RPC key would be visible in the bundle. The API and the crank use `SOLANA_RPC_URL` on the server. The supported wallet catalog is `data/solanaWallets.ts`. `/wallets` has no navbar link: users reach it from `WalletStatusCard` on the home page (shown to guests too) or from the wallet modal. `WalletModal` renders through a portal into `<body>`, because the navbar's `backdrop-filter` would otherwise become the containing block of its fixed overlay.

**Conventions:** each component lives in `components/<Name>/index.tsx`; models are `interface/*.ts` with an `i` prefix (`iPost`, `iComment`, `iProfile`); imports use the `@/` alias, which maps to `pinata_front/`. Styling is Tailwind v4, with theme tokens in `app/globals.css`.

## Coupling with the video scripts

`videos/capture_app.py` drives the UI through accessible names and labels, for example the buttons "Connect Wallet", "Sign out" and "Open post by…", the "New comment" label, and `role=dialog`. Renaming any of these breaks the video capture. Still valid: "Sign out", "Open post by", the dialog, "New comment", "Comment value in SOL", "Comment", "Burst Piñata", "Publish", and `#displayName`/`#username`/`#bio` (now the profile form on `/login`). Gone with the wallet sign-in: `/register`, `#email`, `#password`, `#confirmPassword`, `#identifier`, and the "Create account" and "Sign in" buttons. The capture needs a wallet-capable browser (signing and paying) before it can run again. Since the wallet connection became real, "Connect Wallet" opens the wallet picker, so `rendered/wallet.png` shows that modal instead of a connected wallet; the published videos predate this change. Narration and scene text are generated from `videos/video_content.py`, and the `.srt` files are outputs of it. The `*-video-script.md` files are hand-written, so keep them in sync with `video_content.py` by hand. The MP4s are git-ignored and exist only locally. The published videos are the English renders on YouTube (pitch https://www.youtube.com/watch?v=ev8Xz9rm4Nk, demo https://www.youtube.com/watch?v=Un_GRtISO6M). The pt-BR `.srt` files are timed for the pt-BR narration, not for the English videos.
