//! `pinata-crank`: the automation on its own (see lib.rs for what it does).
//!
//! Settings (environment, or `.env`): DATABASE_URL, or POSTGRES_USER, POSTGRES_PASSWORD,
//! POSTGRES_DB, DATABASE_HOST and DATABASE_PORT; SOLANA_RPC_URL, CRANK_KEYPAIR or
//! CRANK_KEYPAIR_PATH, CRANK_INTERVAL_SECONDS.

use std::env;

use pinata_crank::{Crank, Result};
use sqlx::postgres::{PgConnectOptions, PgPoolOptions};
use tracing::info;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "pinata_crank=info".into()))
        .init();
    if let Err(error) = run().await {
        eprintln!("error: {error}");
        std::process::exit(1);
    }
}

async fn run() -> Result<()> {
    dotenvy::dotenv().ok();
    let db = PgPoolOptions::new().max_connections(2).connect_with(database_options()?).await?;
    let crank = Crank::from_env(db)?;
    tokio::select! {
        _ = crank.run() => {}
        _ = tokio::signal::ctrl_c() => info!("stopping"),
    }
    Ok(())
}

/// PostgreSQL connection. A hosted database (Neon, Render...) gives a connection URL:
/// DATABASE_URL, with `?sslmode=require`. Otherwise, the variables the local database
/// container is created with (POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB) and where
/// to reach it (DATABASE_HOST, DATABASE_PORT: localhost:5433 from this machine,
/// db:5432 inside Docker).
fn database_options() -> std::result::Result<PgConnectOptions, String> {
    if let Ok(url) = env::var("DATABASE_URL") {
        return url
            .parse()
            .map_err(|_| "DATABASE_URL is not a valid PostgreSQL URL".to_string());
    }
    let password = env::var("POSTGRES_PASSWORD").map_err(|_| "POSTGRES_PASSWORD or DATABASE_URL is not set")?;
    let port = var_or("DATABASE_PORT", "5433")
        .parse()
        .map_err(|_| "DATABASE_PORT must be a port number")?;
    Ok(PgConnectOptions::new()
        .host(&var_or("DATABASE_HOST", "localhost"))
        .port(port)
        .username(&var_or("POSTGRES_USER", "pinata"))
        .password(&password)
        .database(&var_or("POSTGRES_DB", "pinata")))
}

fn var_or(name: &str, default: &str) -> String {
    env::var(name).unwrap_or_else(|_| default.to_string())
}
