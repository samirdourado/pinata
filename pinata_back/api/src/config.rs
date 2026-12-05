//! Settings read from environment variables (and from `.env`, when present).

use std::env;

use sqlx::postgres::PgConnectOptions;

pub struct Settings {
    pub database: PgConnectOptions,
    pub bind_addr: String,
    pub rpc_url: String,
    /// Solana cluster of the sign-in message: "devnet" or "mainnet"
    pub solana_cluster: String,
    /// Origin of the web app, shown in the sign-in message the wallet signs
    pub frontend_origin: String,
    /// Mark the session cookie `Secure` (HTTPS only). Off for local development.
    pub cookie_secure: bool,
}

impl Settings {
    pub fn from_env() -> Result<Self, String> {
        dotenvy::dotenv().ok();
        Ok(Self {
            database: database_options()?,
            bind_addr: var_or("BIND_ADDR", "0.0.0.0:8080"),
            rpc_url: var_or("SOLANA_RPC_URL", "https://api.devnet.solana.com"),
            solana_cluster: var_or("SOLANA_CLUSTER", "devnet"),
            frontend_origin: var_or("FRONTEND_ORIGIN", "http://localhost:3000"),
            cookie_secure: var_or("COOKIE_SECURE", "false") == "true",
        })
    }

    /// Host shown in the sign-in message, e.g. "localhost:3000"
    pub fn app_domain(&self) -> &str {
        self.frontend_origin
            .split_once("://")
            .map_or(self.frontend_origin.as_str(), |(_, host)| host)
    }
}

/// PostgreSQL connection from the variables the database container is created with
/// (POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB) and where to reach it
/// (DATABASE_HOST, DATABASE_PORT: localhost:5433 from this machine, db:5432 inside Docker).
fn database_options() -> Result<PgConnectOptions, String> {
    let password = env::var("POSTGRES_PASSWORD").map_err(|_| "POSTGRES_PASSWORD is not set")?;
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
