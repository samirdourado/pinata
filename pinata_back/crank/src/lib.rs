//! Pinata automation (crank). Every cycle it reads every Piñata of the program and:
//! - pays a drawn Piñata's winners (`settle`) and records them in `pinata_winners`;
//! - bursts a creator Piñata that reached 100% of its target;
//! - bursts the platform Piñata at 100%, or on the 1st of the month from its minimum.
//!
//! The program checks every rule again: the crank cannot burst or pay anything
//! the rules do not allow, so its wallet only pays fees and the next platform
//! round's rent (returned when that round is settled).
//!
//! It runs on its own (`pinata-crank`, see main.rs) or inside the API
//! (`RUN_CRANK=true`), which saves a second always-on service on hosts like Render.
//!
//! Settings (environment): SOLANA_RPC_URL, CRANK_INTERVAL_SECONDS, and the wallet:
//! CRANK_KEYPAIR (the keypair file's content) or CRANK_KEYPAIR_PATH (its path).

use std::{env, error::Error, time::Duration};

use anchor_lang::{
    prelude::{Pubkey, Rent},
    solana_program::instruction::Instruction,
    AccountDeserialize, Discriminator,
};
use pinata::{calendar::is_first_day_of_month, ix, pda, Config, Pinata, PinataKind, PinataStatus};
use solana_account_decoder_client_types::UiAccountEncoding;
use solana_commitment_config::CommitmentConfig;
use solana_keypair::{read_keypair, read_keypair_file, Keypair};
use solana_rpc_client::nonblocking::rpc_client::RpcClient;
use solana_rpc_client_api::{
    config::{RpcAccountInfoConfig, RpcProgramAccountsConfig},
    filter::{Memcmp, RpcFilterType},
};
use solana_signer::Signer;
use solana_transaction::Transaction;
use sqlx::PgPool;
use tracing::{info, warn};
use uuid::Uuid;

pub type Result<T> = std::result::Result<T, Box<dyn Error + Send + Sync>>;

/// A drawing Piñata older than this is reported: the oracle should answer in seconds.
const STUCK_DRAW_SECONDS: i64 = 600;

pub struct Crank {
    rpc: RpcClient,
    db: PgPool,
    wallet: Keypair,
    interval: Duration,
}

/// A Piñata account as read from the chain.
struct OnChainPinata {
    address: Pubkey,
    state: Pinata,
    prize_lamports: u64,
}

/// The crank wallet: CRANK_KEYPAIR holds the keypair file's content (a JSON array
/// of 64 numbers, handy as a host's secret variable); otherwise CRANK_KEYPAIR_PATH.
fn wallet_from_env() -> Result<Keypair> {
    if let Some(content) = env::var("CRANK_KEYPAIR").ok().filter(|value| !value.trim().is_empty()) {
        return Ok(read_keypair(&mut content.trim().as_bytes()).map_err(|_| "CRANK_KEYPAIR is not a valid keypair")?);
    }
    let path = env::var("CRANK_KEYPAIR_PATH").map_err(|_| "CRANK_KEYPAIR or CRANK_KEYPAIR_PATH is not set")?;
    Ok(read_keypair_file(&path).map_err(|error| format!("{path}: {error}"))?)
}

impl Crank {
    /// Reads the settings from the environment. The database belongs to the API,
    /// which runs the migrations; the crank only writes winners.
    pub fn from_env(db: PgPool) -> Result<Self> {
        let rpc_url = env::var("SOLANA_RPC_URL").unwrap_or_else(|_| "https://api.devnet.solana.com".into());
        let seconds: u64 = env::var("CRANK_INTERVAL_SECONDS")
            .ok()
            .and_then(|value| value.parse().ok())
            .unwrap_or(15);
        Ok(Self {
            rpc: RpcClient::new_with_commitment(rpc_url, CommitmentConfig::confirmed()),
            db,
            wallet: wallet_from_env()?,
            interval: Duration::from_secs(seconds.max(1)),
        })
    }

    /// Runs a cycle every CRANK_INTERVAL_SECONDS, forever. A failed cycle is
    /// logged and retried on the next one.
    pub async fn run(self) {
        info!(wallet = %self.wallet.pubkey(), program = %pinata::ID, interval = self.interval.as_secs(), "crank started");
        let mut ticker = tokio::time::interval(self.interval);
        loop {
            ticker.tick().await;
            if let Err(error) = self.cycle().await {
                warn!("cycle failed: {error}");
            }
        }
    }

    async fn cycle(&self) -> Result<()> {
        let config = self.config().await?;
        let pinatas = self.pinatas().await?;
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)?
            .as_secs() as i64;

        // Settle first: `settle` needs the platform round that is open right now,
        // and a platform draw below opens a new one.
        for pinata in pinatas.iter().filter(|p| p.state.status == PinataStatus::Drawn) {
            if let Err(error) = self.settle(pinata, &config).await {
                warn!(pinata = %pinata.address, "settle failed: {error}");
            }
        }

        for pinata in pinatas.iter().filter(|p| p.state.status == PinataStatus::Open) {
            let state = &pinata.state;
            let instruction = match state.kind {
                PinataKind::Creator if pinata.prize_lamports >= state.target_lamports => {
                    ix::request_creator_draw(self.wallet.pubkey(), pinata.address)
                }
                PinataKind::Platform
                    if pinata.address == pda::platform_pinata(config.platform_round)
                        && self.platform_draw_due(pinata, &config, now) =>
                {
                    ix::request_platform_draw(self.wallet.pubkey(), config.platform_round)
                }
                _ => continue,
            };
            match self.send(instruction).await {
                Ok(signature) => info!(pinata = %pinata.address, %signature, "burst requested"),
                Err(error) => warn!(pinata = %pinata.address, "burst failed: {error}"),
            }
        }

        for pinata in pinatas.iter().filter(|p| p.state.status == PinataStatus::Drawing) {
            if now - pinata.state.draw_requested_at > STUCK_DRAW_SECONDS {
                warn!(pinata = %pinata.address, "still waiting for the VRF oracle");
            }
        }
        Ok(())
    }

    /// At 100% any day; from its minimum on the 1st of the month (Config timezone).
    fn platform_draw_due(&self, pinata: &OnChainPinata, config: &Config, now: i64) -> bool {
        let state = &pinata.state;
        pinata.prize_lamports >= state.target_lamports
            || (is_first_day_of_month(now, config.params.timezone_offset_seconds)
                && state
                    .threshold_lamports()
                    .is_ok_and(|threshold| pinata.prize_lamports >= threshold))
    }

    /// Records the winners, pays them, then stores the payment transaction.
    async fn settle(&self, pinata: &OnChainPinata, config: &Config) -> Result<()> {
        let state = &pinata.state;
        let kind = match state.kind {
            PinataKind::Creator => "creator",
            PinataKind::Platform => "platform",
        };
        let owner = state.owner.to_string();
        let round = state.round as i64;
        // Recorded before paying, so a crash between the two never loses a winner;
        // the UNIQUE key makes a second attempt a no-op
        for (winner, lamports) in ix::prize_shares(state) {
            sqlx::query(
                "INSERT INTO pinata_winners (id, kind, owner_wallet, round, winner_wallet, prize_lamports, won_at)
                 VALUES ($1, $2, $3, $4, $5, $6, now())
                 ON CONFLICT (kind, owner_wallet, round, winner_wallet) DO NOTHING",
            )
            .bind(Uuid::new_v4())
            .bind(kind)
            .bind(&owner)
            .bind(round)
            .bind(winner.to_string())
            .bind(lamports as i64)
            .execute(&self.db)
            .await?;
        }

        let signature = self
            .send(ix::settle(pinata.address, state, config.params.platform_wallet, config.platform_round))
            .await?;
        sqlx::query(
            "UPDATE pinata_winners SET tx_signature = $4 WHERE kind = $1 AND owner_wallet = $2 AND round = $3",
        )
        .bind(kind)
        .bind(&owner)
        .bind(round)
        .bind(&signature)
        .execute(&self.db)
        .await?;
        info!(pinata = %pinata.address, winners = state.winners().len(), %signature, "settled");
        Ok(())
    }

    async fn config(&self) -> Result<Config> {
        let account = self.rpc.get_account(&pda::config()).await?;
        Ok(Config::try_deserialize(&mut account.data.as_slice())?)
    }

    /// Every Piñata account of the program (filtered by the account discriminator).
    async fn pinatas(&self) -> Result<Vec<OnChainPinata>> {
        let accounts = self
            .rpc
            .get_program_ui_accounts_with_config(
                &pinata::ID,
                RpcProgramAccountsConfig {
                    filters: Some(vec![RpcFilterType::Memcmp(Memcmp::new_raw_bytes(
                        0,
                        Pinata::DISCRIMINATOR.to_vec(),
                    ))]),
                    account_config: RpcAccountInfoConfig {
                        encoding: Some(UiAccountEncoding::Base64),
                        commitment: Some(CommitmentConfig::confirmed()),
                        ..RpcAccountInfoConfig::default()
                    },
                    ..RpcProgramAccountsConfig::default()
                },
            )
            .await?;
        let rent = Rent::default();
        Ok(accounts
            .into_iter()
            .filter_map(|(address, account)| {
                let data = account.data.decode()?;
                let state = Pinata::try_deserialize(&mut data.as_slice()).ok()?;
                let prize_lamports = account.lamports.saturating_sub(rent.minimum_balance(data.len()));
                Some(OnChainPinata { address, state, prize_lamports })
            })
            .collect())
    }

    /// Signs with the crank wallet, sends and waits for confirmation.
    async fn send(&self, instruction: Instruction) -> Result<String> {
        let blockhash = self.rpc.get_latest_blockhash().await?;
        let tx = Transaction::new_signed_with_payer(
            &[instruction],
            Some(&self.wallet.pubkey()),
            &[&self.wallet],
            blockhash,
        );
        Ok(self.rpc.send_and_confirm_transaction(&tx).await?.to_string())
    }
}
