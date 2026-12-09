//! Augusto Pay API: store accounts, card and Pix sales against a simulated
//! acquirer, refunds, receivables and a sales dashboard.

pub mod acquirer;
pub mod auth;
pub mod cnpj;
pub mod dashboard;
pub mod dates;
pub mod error;
pub mod pix;
pub mod rate_limit;
pub mod receivables;
pub mod sales;

use std::str::FromStr;
use std::sync::Arc;
use std::time::Duration;

use axum::Router;
use axum::http::{HeaderName, HeaderValue, Method, header};
use axum::middleware;
use axum::routing::{get, post};
use sqlx::SqlitePool;
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions};
use tower_http::cors::CorsLayer;
use tower_http::trace::TraceLayer;
use utoipa::OpenApi;
use utoipa::openapi::security::{HttpAuthScheme, HttpBuilder, SecurityScheme};
use utoipa_scalar::{Scalar, Servable};

#[derive(Clone)]
pub struct AppState {
    pub db: SqlitePool,
    pub jwt: Arc<auth::JwtKeys>,
}

#[derive(OpenApi)]
#[openapi(
    info(title = "Augusto Pay API", description = "Maquininha de demonstração: nenhum dinheiro de verdade passa por aqui."),
    paths(
        auth::signup, auth::login, auth::me,
        sales::create, sales::list, sales::get, sales::refund, sales::simulate_pix_payment,
        dashboard::get, receivables::list,
    ),
    modifiers(&BearerAuth),
    tags((name = "auth"), (name = "sales"), (name = "reports")),
)]
pub struct ApiDoc;

struct BearerAuth;

impl utoipa::Modify for BearerAuth {
    fn modify(&self, openapi: &mut utoipa::openapi::OpenApi) {
        let components = openapi.components.get_or_insert_with(Default::default);
        components.add_security_scheme(
            "bearer",
            SecurityScheme::Http(HttpBuilder::new().scheme(HttpAuthScheme::Bearer).bearer_format("JWT").build()),
        );
    }
}

/// Attempts per IP per minute on signup and login.
const AUTH_ATTEMPTS_PER_MINUTE: u32 = 10;

pub fn router(state: AppState) -> Router {
    let limiter = rate_limit::RateLimiter::new(AUTH_ATTEMPTS_PER_MINUTE, Duration::from_secs(60));
    let auth_routes = Router::new()
        .route("/v1/auth/signup", post(auth::signup))
        .route("/v1/auth/login", post(auth::login))
        .route_layer(middleware::from_fn_with_state(limiter, rate_limit::limit));

    Router::new()
        .route("/health", get(|| async { "ok" }))
        .merge(auth_routes)
        .route("/v1/me", get(auth::me))
        .route("/v1/sales", post(sales::create).get(sales::list))
        .route("/v1/sales/{id}", get(sales::get))
        .route("/v1/sales/{id}/refund", post(sales::refund))
        .route("/v1/sales/{id}/pix/simulate-payment", post(sales::simulate_pix_payment))
        .route("/v1/dashboard", get(dashboard::get))
        .route("/v1/receivables", get(receivables::list))
        .route("/openapi.json", get(|| async { axum::Json(ApiDoc::openapi()) }))
        .merge(Scalar::with_url("/docs", ApiDoc::openapi()))
        .layer(cors())
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

/// Only browsers care about CORS, and the only browser client is the web demo (plus Expo's dev
/// server). The Android app isn't affected. Auth is a bearer token, never cookies.
fn cors() -> CorsLayer {
    let origins = ["https://augustoemiliano.github.io", "http://localhost:8081"].map(HeaderValue::from_static);
    CorsLayer::new()
        .allow_origin(origins)
        .allow_methods([Method::GET, Method::POST])
        .allow_headers([header::AUTHORIZATION, header::CONTENT_TYPE, HeaderName::from_static("idempotency-key")])
        .max_age(Duration::from_secs(600))
}

/// Opens (or creates) the SQLite file and runs pending migrations.
pub async fn connect(url: &str) -> Result<SqlitePool, sqlx::Error> {
    let options = SqliteConnectOptions::from_str(url)?
        .create_if_missing(true)
        .foreign_keys(true)
        .journal_mode(SqliteJournalMode::Wal);
    // An in-memory database lives inside one connection, so the pool must not open a second one.
    let max = if url.contains(":memory:") { 1 } else { 5 };
    let pool = SqlitePoolOptions::new().max_connections(max).connect_with(options).await?;
    sqlx::migrate!("./migrations").run(&pool).await?;
    Ok(pool)
}
