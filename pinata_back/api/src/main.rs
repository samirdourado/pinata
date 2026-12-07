//! Pinata HTTP API. The database keeps the content (profiles, posts, comments,
//! votes, winners); Solana keeps the money. See pinata_back/README.md.
//!
//! `pinata-api` runs the server, after applying any pending migrations. With
//! RUN_CRANK=true it also runs the crank (pinata_back/crank) in the background.

mod auth;
mod chain;
mod comments;
mod config;
mod error;
mod pinatas;
mod posts;
mod users;

use std::sync::Arc;

use axum::{
    extract::{Request, State},
    http::StatusCode,
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use sqlx::{postgres::PgPoolOptions, PgPool};
use tower_http::trace::TraceLayer;
use tracing_subscriber::EnvFilter;

use crate::{chain::Chain, config::Settings};

/// Shared by every request handler.
#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub chain: Arc<Chain>,
    pub settings: Arc<Settings>,
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| "pinata_api=info,pinata_crank=info,tower_http=info".into()),
        )
        .init();
    if let Err(error) = run().await {
        eprintln!("error: {error}");
        std::process::exit(1);
    }
}

async fn run() -> Result<(), Box<dyn std::error::Error>> {
    let settings = Settings::from_env()?;
    let db = PgPoolOptions::new().max_connections(10).connect_with(settings.database.clone()).await?;
    // Migrations are compiled into the binary from api/migrations/
    sqlx::migrate!().run(&db).await?;

    if settings.run_crank {
        // Fails here on a missing or invalid wallet, rather than serving without automation
        let crank = pinata_crank::Crank::from_env(db.clone()).map_err(|error| format!("crank: {error}"))?;
        tokio::spawn(crank.run());
    }

    serve(db, settings).await
}

async fn serve(db: PgPool, settings: Settings) -> Result<(), Box<dyn std::error::Error>> {
    // No CORS: browsers never call the API directly. The web app's server
    // forwards /api/... to it (pinata_front/app/api/[...path]/route.ts), so a
    // page on any other site cannot read the API's answers.
    let listener = tokio::net::TcpListener::bind(&settings.bind_addr).await?;
    tracing::info!("listening on {}", settings.bind_addr);

    let state = AppState {
        db,
        chain: Arc::new(Chain::new(settings.rpc_url.clone())),
        settings: Arc::new(settings),
    };
    let app = Router::new()
        .route("/auth/nonce", post(auth::nonce))
        .route("/auth/verify", post(auth::verify))
        .route("/auth/logout", post(auth::logout))
        .route("/me", get(users::me).patch(users::update_me))
        .route("/users/{username}", get(users::profile))
        .route("/users/{username}/pinata", get(pinatas::creator))
        .route("/users/{username}/comments", get(comments::by_user))
        .route("/posts", get(posts::list).post(posts::create))
        .route("/posts/{id}", get(posts::detail))
        .route("/posts/{id}/vote", post(posts::vote))
        .route("/posts/{id}/comments", post(comments::create))
        .route("/comments/{id}/confirm", post(comments::confirm))
        .route("/pinatas/rules", get(pinatas::rules))
        .route("/pinatas/platform", get(pinatas::platform))
        .route("/pinatas/winners", get(pinatas::recent_winners))
        // Every route above needs the proxy's key; the host's health check does not
        .route_layer(middleware::from_fn_with_state(state.clone(), require_proxy_key))
        .route("/health", get(|| async { "ok" }))
        .layer(TraceLayer::new_for_http())
        .with_state(state);

    axum::serve(listener, app)
        .with_graceful_shutdown(async {
            tokio::signal::ctrl_c().await.ok();
        })
        .await?;
    Ok(())
}

/// Refuses requests without the web app proxy's key, when API_PROXY_KEY is set.
async fn require_proxy_key(State(state): State<AppState>, request: Request, next: Next) -> Response {
    if let Some(expected) = &state.settings.proxy_key {
        let given = request
            .headers()
            .get("x-pinata-proxy-key")
            .and_then(|value| value.to_str().ok())
            .unwrap_or_default();
        if !constant_time_eq(given.as_bytes(), expected.as_bytes()) {
            return (StatusCode::FORBIDDEN, Json(serde_json::json!({ "error": "Forbidden" }))).into_response();
        }
    }
    next.run(request).await
}

/// Compares without stopping at the first different byte, so timing says nothing about the key.
fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |diff, (x, y)| diff | (x ^ y)) == 0
}
