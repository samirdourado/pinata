//! Admin command line for the Pinata program.
//!
//! Run from `pinata_back/` (inside the anchor container):
//!   cargo run -p pinata-cli -- init cli/config/devnet.json
//!   cargo run -p pinata-cli -- update-config cli/config/devnet.json
//!   cargo run -p pinata-cli -- status
//!
//! Options: `--url <rpc>` (default: public Devnet RPC) and `--keypair <file>`
//! (default: keys/deploy-keypair.json, the admin and upgrade authority).

use std::{error::Error, fs, str::FromStr};

use anchor_lang::{prelude::Pubkey, solana_program::instruction::Instruction, AccountDeserialize};
use pinata::{ix, pda, Config, ConfigParams, FeeSplit, Pinata};
use serde::Deserialize;
use solana_commitment_config::CommitmentConfig;
use solana_keypair::{read_keypair_file, Keypair};
use solana_rpc_client::rpc_client::RpcClient;
use solana_signer::Signer;
use solana_transaction::Transaction;

type Result<T> = std::result::Result<T, Box<dyn Error>>;

const SOL: u64 = 1_000_000_000;
const DEVNET_URL: &str = "https://api.devnet.solana.com";
const DEFAULT_KEYPAIR: &str = "keys/deploy-keypair.json";

/// The Config parameters as kept in `cli/config/*.json` (amounts in lamports,
/// percentages in basis points: 10000 = 100%).
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ConfigFile {
    platform_wallet: String,
    creator_bps: u16,
    creator_pinata_bps: u16,
    platform_pool_bps: u16,
    platform_bps: u16,
    min_comment_lamports: u64,
    creator_target_min_lamports: u64,
    creator_target_max_lamports: u64,
    creator_threshold_min_bps: u16,
    creator_threshold_max_bps: u16,
    platform_target_lamports: u64,
    platform_threshold_bps: u16,
    platform_winners: u8,
    timezone_offset_seconds: i32,
}

/// Reads a Config file. The program validates the values again when it receives them.
fn read_params(path: &str) -> Result<ConfigParams> {
    let text = fs::read_to_string(path).map_err(|error| format!("{path}: {error}"))?;
    let file: ConfigFile = serde_json::from_str(&text).map_err(|error| format!("{path}: {error}"))?;
    Ok(ConfigParams {
        platform_wallet: Pubkey::from_str(&file.platform_wallet)
            .map_err(|_| format!("{path}: platform_wallet is not a valid address"))?,
        split: FeeSplit {
            creator_bps: file.creator_bps,
            creator_pinata_bps: file.creator_pinata_bps,
            platform_pool_bps: file.platform_pool_bps,
            platform_bps: file.platform_bps,
        },
        min_comment_lamports: file.min_comment_lamports,
        creator_target_min_lamports: file.creator_target_min_lamports,
        creator_target_max_lamports: file.creator_target_max_lamports,
        creator_threshold_min_bps: file.creator_threshold_min_bps,
        creator_threshold_max_bps: file.creator_threshold_max_bps,
        platform_target_lamports: file.platform_target_lamports,
        platform_threshold_bps: file.platform_threshold_bps,
        platform_winners: file.platform_winners,
        timezone_offset_seconds: file.timezone_offset_seconds,
    })
}

fn main() {
    if let Err(error) = run() {
        eprintln!("error: {error}");
        std::process::exit(1);
    }
}

fn run() -> Result<()> {
    let mut url = DEVNET_URL.to_string();
    let mut keypair_path = DEFAULT_KEYPAIR.to_string();
    let mut positional = Vec::new();
    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--url" => url = args.next().ok_or("--url needs a value")?,
            "--keypair" => keypair_path = args.next().ok_or("--keypair needs a value")?,
            _ => positional.push(arg),
        }
    }

    let client = Client {
        rpc: RpcClient::new_with_commitment(url, CommitmentConfig::confirmed()),
        admin: read_keypair_file(&keypair_path).map_err(|error| format!("{keypair_path}: {error}"))?,
    };
    match positional.iter().map(String::as_str).collect::<Vec<_>>().as_slice() {
        ["init", config_file] => client.init(read_params(config_file)?),
        ["update-config", config_file] => client.update_config(read_params(config_file)?),
        ["status"] => client.status(),
        _ => Err("usage: pinata-cli [--url <rpc>] [--keypair <file>] \
                  init <config.json> | update-config <config.json> | status"
            .into()),
    }
}

struct Client {
    rpc: RpcClient,
    admin: Keypair,
}

impl Client {
    /// Creates the Config and the first platform Piñata. Run right after the
    /// deploy, with the program's upgrade authority (the program rejects anyone else).
    fn init(&self, params: ConfigParams) -> Result<()> {
        if self.fetch::<Config>(&pda::config())?.is_some() {
            println!("Already initialized.");
            return self.status();
        }
        self.send(ix::initialize(self.admin.pubkey(), params))?;
        self.status()
    }

    /// Replaces the Config parameters. Piñatas already open keep their own target and minimum.
    fn update_config(&self, params: ConfigParams) -> Result<()> {
        self.send(ix::update_config(self.admin.pubkey(), params))?;
        self.status()
    }

    fn status(&self) -> Result<()> {
        let config = self.fetch::<Config>(&pda::config())?.ok_or("not initialized: run init")?;
        let params = &config.params;
        println!("Program          {}", pinata::ID);
        println!("Config           {}", pda::config());
        println!("Admin            {}", config.admin);
        println!("Platform wallet  {}", params.platform_wallet);
        println!(
            "Split (bps)      creator {} / creator Piñata {} / platform Piñata {} / platform {}",
            params.split.creator_bps,
            params.split.creator_pinata_bps,
            params.split.platform_pool_bps,
            params.split.platform_bps
        );
        println!("Minimum comment  {}", sol(params.min_comment_lamports));
        println!(
            "Creator targets  {} to {}, early burst from {}% to {}%",
            sol(params.creator_target_min_lamports),
            sol(params.creator_target_max_lamports),
            params.creator_threshold_min_bps / 100,
            params.creator_threshold_max_bps / 100
        );

        let pool = pda::platform_pinata(config.platform_round);
        let account = self.rpc.get_account(&pool)?;
        let state = Pinata::try_deserialize(&mut account.data.as_slice())?;
        let rent = self.rpc.get_minimum_balance_for_rent_exemption(account.data.len())?;
        println!("\nPlatform Piñata round {} ({pool})", config.platform_round);
        println!("  status   {:?}", state.status);
        println!("  prize    {} of {}", sol(account.lamports - rent), sol(state.target_lamports));
        println!("  tickets  {}", state.ticket_count);
        Ok(())
    }

    /// Reads and decodes an account, or None if it does not exist.
    fn fetch<T: AccountDeserialize>(&self, address: &Pubkey) -> Result<Option<T>> {
        let account = self.rpc.get_account_with_commitment(address, self.rpc.commitment())?.value;
        account
            .map(|account| T::try_deserialize(&mut account.data.as_slice()).map_err(Into::into))
            .transpose()
    }

    /// Signs with the admin key, sends and waits for confirmation.
    fn send(&self, instruction: Instruction) -> Result<()> {
        let blockhash = self.rpc.get_latest_blockhash()?;
        let tx = Transaction::new_signed_with_payer(
            &[instruction],
            Some(&self.admin.pubkey()),
            &[&self.admin],
            blockhash,
        );
        let signature = self.rpc.send_and_confirm_transaction(&tx).map_err(|error| format!("{error:#?}"))?;
        println!("tx {signature}");
        Ok(())
    }
}

fn sol(lamports: u64) -> String {
    format!("{} SOL", lamports as f64 / SOL as f64)
}
