# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Pinata is a hackathon prototype of a Solana SocialFi app: posting is free, comments carry a small SOL fee, and 40% of each fee fills the post author's "Creator Piñata" prize pool. **Sign-in is real, payments are not yet:** users sign in with a Solana wallet (Devnet) through the API in `pinata_back/api`, but payments, Piñata balances and prizes are simulated, and posts, comments and votes still live in the browser's `localStorage`. The on-chain program (on Devnet) is not called by the frontend yet. The READMEs are bilingual (English and pt-BR); keep both language sections in sync when you edit them.

- `pinata_front/`: the Next.js app (everything that runs), with its `Dockerfile`
- `pinata_back/`: Cargo workspace (phase 3 of 5; the frontend only uses the API's sign-in so far). Design and business rules: `pinata_back/docs/DESIGN.md` (pt-BR).
  - `programs/pinata`: the Solana program in Rust/Anchor, deployed to Devnet and tested with a real VRF draw.
  - `api`: the HTTP API (Axum, SQLx, PostgreSQL).
  - `cli`: a Rust client for Devnet.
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

Solana program (`pinata_back/`), through the `anchor` service (profile `tools`, image `solanafoundation/anchor:v1.0.2`), from the repo root:

```bash
docker compose run --rm anchor anchor build      # target/deploy/pinata.so
docker compose run --rm anchor anchor run test   # anchor build + cargo test (unit + LiteSVM)
docker compose run --rm anchor cargo test --test test_draws <name>   # one test
docker compose run --rm anchor cargo run -q -p pinata-cli -- status  # Devnet state (also: init <wallet>, draw-demo)
```

- Devnet: program `CThrD6V4…`, admin and upgrade authority `keys/deploy-keypair.json` (`DFmPPpaV…`), platform wallet `BHC69pYb…` (the user holds its key). Deploy and upgrade commands are in `pinata_back/README.md`. Every keypair in `keys/` is a secret: generate new ones with `solana-keygen new --silent` so no seed phrase is printed.
- `programs/pinata/src/pda.rs` is the single source of account addresses; the CLI, the API and the tests import it.

API (`pinata_back/api`), from the repo root:

```bash
docker compose --profile api up --build -d db api                       # db (pinata-db, host port 5433) + api (pinata-api, port 8080)
docker compose run --rm anchor cargo run -q -p pinata-api -- seed  # demo data from mockData.ts (--reset to recreate)
docker compose run --rm anchor cargo run -q -p pinata-cli -- demo-pinatas                # Devnet Piñatas for the demo profiles
docker compose run --rm anchor cargo run -q -p pinata-cli -- api-demo http://api:8080    # end-to-end test: sign-in, paid comment, vote
```

- The `anchor` container reaches the database as `db` (its `DATABASE_URL` is set in `compose.yaml`) and the API as `api`. Settings are environment variables listed in `api/.env.example`. A local `pinata_back/.env` (git-ignored) sets `DEMO_OWNER_WALLET`, the user's dev wallet that owns the demo profile `samirdourado`.
- Migrations live in `api/migrations/` and run when the API starts (`sqlx::migrate!`). Queries use the runtime `sqlx::query_as` (no compile-time `query!`), so building needs no database.
- Sign-in is the wallet only (no passwords). `/auth/nonce` returns a Sign In With Solana message, `/auth/verify` checks the ed25519 signature, and the session is an HttpOnly cookie (`pinata_session`) whose SHA-256 is stored. CORS allows only `FRONTEND_ORIGIN`, with credentials.
- Comments are keyed by the paying wallet (`commenter_wallet`), not by account. They link to profiles with `LEFT JOIN users ON users.wallet = comments.commenter_wallet`, so an anonymous commenter who signs in later sees their old comments under their profile.
- A comment is `pending` until `/comments/{id}/confirm`. `chain.rs` then fetches the transaction and matches the `pay_comment` instruction: comment id (UUID bytes), commenter, creator, creator Piñata and amount. The account positions follow the field order of `PayComment`, so reordering that struct breaks the check.
- Demo profiles get keypairs in `keys/demo/` (created by `seed`). `samirdourado` uses `DEMO_OWNER_WALLET` instead.

- `target/`, the Cargo caches and `~/.config/solana` are Docker volumes, not the host folder. The program keypair is `pinata_back/keys/pinata-program-keypair.json` (git-ignored, program id `CThrD6V4TBegostJqwo9PvGVRZnEUkDba5mNDxv5toN8`). The `pre_build` hook in `Anchor.toml` copies it into `target/deploy/`. Do not run `anchor keys sync` blindly: it rewrites the id from whatever keypair is in `target/deploy/`.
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
- `apiClient.ts`: `apiRequest()` calls the API with `credentials: "include"` and throws `ApiError` with the API's `{"error"}` message. The API URL is `NEXT_PUBLIC_API_URL` (default `http://localhost:8080`). The API's CORS accepts only `FRONTEND_ORIGIN` (`http://localhost:3000`), so the app must be opened at that exact origin.
- `socialStore.ts`: posts, comments, votes, profiles and Piñata winners, stored as a single blob (`pinata-social-state-v2`). Every mutation goes through `publish()`, which replaces `state`, writes to localStorage and notifies listeners. A `storage` event listener keeps tabs in sync. If you change the shape of `SocialState`, update `parseStoredState` too, and consider bumping the key version.

**React bindings (`components/`):**

- `SocialProvider` is a pass-through wrapper. The real hook is `useSocial()`, which uses `useSyncExternalStore(subscribeSocial, getSocialSnapshot, getInitialSocialSnapshot)` and returns the state plus the store's mutation functions. The server snapshot is the mock seed data, so a hydration mismatch happens whenever local state differs from the seed.
- `useAuth()` follows the same pattern as `useSocial()`: every caller reads the session with `useSyncExternalStore(subscribeAuth, getAuthSnapshot, getServerAuthSnapshot)`. The actions are `signIn` (signs with the connected wallet from `useWallet()`), `updateProfile` and `logout`. Do not move the session into React context: the Navbar sits in a Suspense boundary and hydrates after the provider, so a context value updated in between causes a hydration mismatch, while a direct `useSyncExternalStore` call gets the server snapshot during its own hydration. `getAuthSnapshot()` is cached in `authStore.ts` and reset by every session change. `AuthProvider` is a pass-through wrapper that connects the two stores: whenever a user is signed in, it calls `upsertProfile(authUserToProfile(user))` so that each account has a social profile. It also signs out when the connected wallet differs from the session's wallet, because the wallet is the account. There is no `/register`: the first sign-in creates the account. `WalletSignInButton` (navbar and `/login`) connects and signs in with one click: it selects the only detected Solana wallet, or opens `WalletModal` when there are several or none, and signs in once the wallet connects. A first sign-in goes to `/login` (`WalletSignIn`) to complete the profile. When a username changes, `updateSocialProfile` rewrites the handle, name and avatar on every post, comment and winner record.

**Domain math (`utils/pinata.ts`):** `PINATA_COMMENT_SHARE = 0.4` and `MIN_COMMENT_SOL = 0.005`. A profile's Piñata balance is computed from comments on that creator's posts since `profile.pinataStartedAt`; it is never stored. `popProfilePinata` (in socialStore) requires the balance to reach 60% of `pinataTargetSol`, then picks a random commenter other than the owner, records the winner (the latest 5 are kept) and resets the round by setting `pinataStartedAt`. No SOL is moved.

**Seed data:** `data/mockData.ts` provides the demo profiles, posts and winners. The API seeds the same demo profiles, so their usernames are taken there (the wallet in `DEMO_OWNER_WALLET` signs in as `samirdourado`). `CURRENT_USER_HANDLE` is the author fallback when no one is signed in.

**Solana wallet (`components/SolanaProvider`, `utils/solana.ts`):** `SolanaProvider` wraps the whole app (outermost in `app/layout.tsx`) with `ConnectionProvider` and `WalletProvider`. It passes no legacy adapters, so only Wallet Standard wallets that register a Solana account are detected; EVM-only wallets never appear. `autoConnect` is on, so `select(walletName)` triggers the connection, and errors arrive through `onError` and are exposed by `useWalletError()`. `useDetectedWallets()` returns an empty list until hydration (`useIsHydrated()` tells the two cases apart), because browser extensions are invisible on the server; reading `useWallet().wallets` directly in rendered output causes a hydration mismatch. `useWalletBalance()` reads the balance from the RPC and subscribes to account changes. The app is fixed to Devnet and the public Devnet RPC (`utils/solana.ts`); the only environment variable is `NEXT_PUBLIC_API_URL`. The supported wallet catalog is `data/solanaWallets.ts`. `/wallets` has no navbar link: users reach it from `WalletStatusCard` on the home page (shown to guests too) or from the wallet modal. `WalletModal` renders through a portal into `<body>`, because the navbar's `backdrop-filter` would otherwise become the containing block of its fixed overlay.

**Conventions:** each component lives in `components/<Name>/index.tsx`; models are `interface/*.ts` with an `i` prefix (`iPost`, `iComment`, `iProfile`); imports use the `@/` alias, which maps to `pinata_front/`. Styling is Tailwind v4, with theme tokens in `app/globals.css`.

## Coupling with the video scripts

`videos/capture_app.py` drives the UI through accessible names and labels, for example the buttons "Connect Wallet", "Sign out" and "Open post by…", the "New comment" label, and `role=dialog`. Renaming any of these breaks the video capture. The capture still drives the old `/register` and password sign-in, which no longer exist; it needs a wallet-capable browser before it can run again. Since the wallet connection became real, "Connect Wallet" opens the wallet picker, so `rendered/wallet.png` shows that modal instead of a connected wallet; the published videos predate this change. Narration and scene text are generated from `videos/video_content.py`, and the `.srt` files are outputs of it. The `*-video-script.md` files are hand-written, so keep them in sync with `video_content.py` by hand. The MP4s are git-ignored and exist only locally. The published videos are the English renders on YouTube (pitch https://www.youtube.com/watch?v=ev8Xz9rm4Nk, demo https://www.youtube.com/watch?v=Un_GRtISO6M). The pt-BR `.srt` files are timed for the pt-BR narration, not for the English videos.
