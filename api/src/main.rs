use std::sync::Arc;

use augusto_pay_api::{AppState, auth::JwtKeys, connect, router};
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "info,tower_http=info".into()))
        .init();

    let database_url = std::env::var("DATABASE_URL").unwrap_or_else(|_| "sqlite://augusto-pay.db".into());
    let port: u16 = std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(8080);
    let secret = std::env::var("JWT_SECRET").map_err(|_| "JWT_SECRET is required")?;
    if secret.len() < 32 {
        return Err("JWT_SECRET must have at least 32 characters".into());
    }

    let db = connect(&database_url).await?;
    let app = router(AppState { db, jwt: Arc::new(JwtKeys::new(secret.as_bytes())?) });

    let listener = tokio::net::TcpListener::bind(("0.0.0.0", port)).await?;
    tracing::info!("listening on http://localhost:{port} (docs at /docs)");
    // Connect info gives the rate limiter the client IP.
    axum::serve(listener, app.into_make_service_with_connect_info::<std::net::SocketAddr>()).await?;
    Ok(())
}
