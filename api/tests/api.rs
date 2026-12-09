//! End-to-end tests over HTTP against an in-memory SQLite, one fresh database per test.

use std::sync::Arc;

use augusto_pay_api::{AppState, auth::JwtKeys, connect, router};
use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;

async fn app() -> Router {
    let db = connect("sqlite::memory:").await.expect("db");
    let jwt = Arc::new(JwtKeys::new(b"test-secret-with-at-least-32-characters").unwrap());
    router(AppState { db, jwt })
}

async fn call(
    app: &Router,
    method: &str,
    path: &str,
    token: Option<&str>,
    body: Option<Value>,
    key: Option<&str>,
) -> (StatusCode, Value) {
    let mut req = Request::builder().method(method).uri(path).header("content-type", "application/json");
    if let Some(t) = token {
        req = req.header("authorization", format!("Bearer {t}"));
    }
    if let Some(k) = key {
        req = req.header("idempotency-key", k);
    }
    let body = body.map_or_else(Body::empty, |b| Body::from(b.to_string()));
    let res = app.clone().oneshot(req.body(body).unwrap()).await.unwrap();
    let status = res.status();
    let bytes = res.into_body().collect().await.unwrap().to_bytes();
    let json = if bytes.is_empty() { Value::Null } else { serde_json::from_slice(&bytes).unwrap_or(Value::Null) };
    (status, json)
}

async fn signup(app: &Router, email: &str, cnpj: &str) -> String {
    let (status, body) = call(
        app,
        "POST",
        "/v1/auth/signup",
        None,
        Some(json!({"store_name": "Padaria Bom Dia", "cnpj": cnpj, "email": email, "password": "senha1234"})),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "{body}");
    body["token"].as_str().unwrap().to_string()
}

async fn sell(app: &Router, token: &str, body: Value) -> (StatusCode, Value) {
    call(app, "POST", "/v1/sales", Some(token), Some(body), None).await
}

#[tokio::test]
async fn signup_login_and_me() {
    let app = app().await;
    signup(&app, "Ana@Padaria.com", "11.222.333/0001-81").await;

    let (status, body) = call(
        &app,
        "POST",
        "/v1/auth/login",
        None,
        Some(json!({"email": "ana@padaria.com", "password": "senha1234"})),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let token = body["token"].as_str().unwrap();

    let (status, me) = call(&app, "GET", "/v1/me", Some(token), None, None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(me["store_name"], "Padaria Bom Dia");
    assert_eq!(me["cnpj"], "11222333000181");

    // Same message for wrong password and unknown e-mail.
    let (s1, b1) = call(
        &app,
        "POST",
        "/v1/auth/login",
        None,
        Some(json!({"email": "ana@padaria.com", "password": "errada123"})),
        None,
    )
    .await;
    let (s2, b2) = call(
        &app,
        "POST",
        "/v1/auth/login",
        None,
        Some(json!({"email": "ninguem@x.com", "password": "senha1234"})),
        None,
    )
    .await;
    assert_eq!((s1, s2), (StatusCode::UNAUTHORIZED, StatusCode::UNAUTHORIZED));
    assert_eq!(b1, b2);

    let (status, body) = call(
        &app,
        "POST",
        "/v1/auth/signup",
        None,
        Some(json!({"store_name": "Outra", "cnpj": "11222333000181", "email": "outra@x.com", "password": "senha1234"})),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(body["error"]["code"], "already_registered");

    let (status, body) = call(
        &app,
        "POST",
        "/v1/auth/signup",
        None,
        Some(json!({"store_name": "Outra", "cnpj": "11222333000182", "email": "outra@x.com", "password": "senha1234"})),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(body["error"]["code"], "invalid_cnpj");
}

#[tokio::test]
async fn routes_need_a_valid_token() {
    let app = app().await;
    let (status, _) = call(&app, "GET", "/v1/sales", None, None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    let (status, _) = call(&app, "GET", "/v1/sales", Some("not.a.token"), None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn card_sales_approve_decline_and_refund() {
    let app = app().await;
    let token = signup(&app, "ana@padaria.com", "11.222.333/0001-81").await;

    let (status, sale) =
        sell(&app, &token, json!({"amount_cents": 12_500, "method": "credit", "installments": 3})).await;
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(sale["status"], "approved");
    assert_eq!(sale["auth_code"].as_str().unwrap().len(), 6);

    let (_, declined) = sell(&app, &token, json!({"amount_cents": 4_051, "method": "debit"})).await;
    assert_eq!(declined["status"], "declined");
    assert_eq!(declined["decline_reason"], "insufficient_funds");

    // Credit 3x: receivables in 30, 60 and 90 days.
    let today = time::OffsetDateTime::now_utc().to_offset(time::macros::offset!(-3)).date();
    let to = today + time::Duration::days(100);
    let (_, rec) = call(&app, "GET", &format!("/v1/receivables?from={today}&to={to}"), Some(&token), None, None).await;
    assert_eq!(rec["total_cents"], 12_500);
    assert_eq!(rec["days"].as_array().unwrap().len(), 3);

    let id = sale["id"].as_str().unwrap();
    let (status, refunded) = call(&app, "POST", &format!("/v1/sales/{id}/refund"), Some(&token), None, None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(refunded["status"], "refunded");
    assert!(refunded["refunded_at"].is_string());

    let (status, body) = call(&app, "POST", &format!("/v1/sales/{id}/refund"), Some(&token), None, None).await;
    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(body["error"]["code"], "not_refundable");

    let (_, rec) = call(&app, "GET", &format!("/v1/receivables?from={today}&to={to}"), Some(&token), None, None).await;
    assert_eq!(rec["total_cents"], 0, "refund cancels the receivables");

    let declined_id = declined["id"].as_str().unwrap();
    let (status, _) = call(&app, "POST", &format!("/v1/sales/{declined_id}/refund"), Some(&token), None, None).await;
    assert_eq!(status, StatusCode::CONFLICT);
}

#[tokio::test]
async fn pix_is_pending_until_paid() {
    let app = app().await;
    let token = signup(&app, "ana@padaria.com", "11.222.333/0001-81").await;

    let (status, sale) = sell(&app, &token, json!({"amount_cents": 4_022, "method": "pix"})).await;
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(sale["status"], "pending");
    let code = sale["pix"]["br_code"].as_str().unwrap();
    assert!(code.starts_with("000201") && code.contains("br.gov.bcb.pix") && code.contains("540540.22"));

    let id = sale["id"].as_str().unwrap();
    let (status, paid) =
        call(&app, "POST", &format!("/v1/sales/{id}/pix/simulate-payment"), Some(&token), None, None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(paid["status"], "approved");

    let (status, body) =
        call(&app, "POST", &format!("/v1/sales/{id}/pix/simulate-payment"), Some(&token), None, None).await;
    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(body["error"]["code"], "pix_not_pending");
}

#[tokio::test]
async fn idempotency_key_prevents_double_charge() {
    let app = app().await;
    let token = signup(&app, "ana@padaria.com", "11.222.333/0001-81").await;
    let body = json!({"amount_cents": 9_900, "method": "debit"});

    let (s1, first) = call(&app, "POST", "/v1/sales", Some(&token), Some(body.clone()), Some("tap-123")).await;
    let (s2, again) = call(&app, "POST", "/v1/sales", Some(&token), Some(body), Some("tap-123")).await;
    assert_eq!((s1, s2), (StatusCode::CREATED, StatusCode::OK));
    assert_eq!(first["id"], again["id"]);

    let (status, err) = call(
        &app,
        "POST",
        "/v1/sales",
        Some(&token),
        Some(json!({"amount_cents": 1, "method": "debit"})),
        Some("tap-123"),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(err["error"]["code"], "idempotency_mismatch");

    let (_, page) = call(&app, "GET", "/v1/sales", Some(&token), None, None).await;
    assert_eq!(page["items"].as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn list_filters_pages_and_dashboard() {
    let app = app().await;
    let token = signup(&app, "ana@padaria.com", "11.222.333/0001-81").await;
    for (cents, method) in [(10_000, "credit"), (5_000, "debit"), (2_000, "debit"), (3_051, "credit")] {
        sell(&app, &token, json!({"amount_cents": cents, "method": method})).await;
    }

    let (_, debit) = call(&app, "GET", "/v1/sales?method=debit", Some(&token), None, None).await;
    assert_eq!(debit["items"].as_array().unwrap().len(), 2);

    let (_, p1) = call(&app, "GET", "/v1/sales?limit=3", Some(&token), None, None).await;
    assert_eq!(p1["items"].as_array().unwrap().len(), 3);
    let cursor = p1["next_cursor"].as_str().unwrap();
    let (_, p2) = call(&app, "GET", &format!("/v1/sales?limit=3&cursor={cursor}"), Some(&token), None, None).await;
    assert_eq!(p2["items"].as_array().unwrap().len(), 1);
    assert!(p2["next_cursor"].is_null());

    let (status, d) = call(&app, "GET", "/v1/dashboard", Some(&token), None, None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(d["approved_total_cents"], 17_000);
    assert_eq!(d["approved_count"], 3);
    assert_eq!(d["average_ticket_cents"], 5_666);
    assert_eq!(d["declined_count"], 1);
    assert_eq!(d["by_method"][0]["method"], "credit");

    let (status, body) =
        call(&app, "GET", "/v1/dashboard?from=2026-12-10&to=2026-12-01", Some(&token), None, None).await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(body["error"]["code"], "invalid_range");
}

#[tokio::test]
async fn stores_never_see_each_other() {
    let app = app().await;
    let ana = signup(&app, "ana@padaria.com", "11.222.333/0001-81").await;
    let bia = signup(&app, "bia@mercado.com", "11.444.777/0001-61").await;

    let (_, sale) = sell(&app, &ana, json!({"amount_cents": 1_000, "method": "debit"})).await;
    let id = sale["id"].as_str().unwrap();

    let (status, _) = call(&app, "GET", &format!("/v1/sales/{id}"), Some(&bia), None, None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (status, _) = call(&app, "POST", &format!("/v1/sales/{id}/refund"), Some(&bia), None, None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (_, page) = call(&app, "GET", "/v1/sales", Some(&bia), None, None).await;
    assert!(page["items"].as_array().unwrap().is_empty());
}

#[tokio::test]
async fn openapi_lists_the_routes() {
    let app = app().await;
    let (status, doc) = call(&app, "GET", "/openapi.json", None, None, None).await;
    assert_eq!(status, StatusCode::OK);
    for path in ["/v1/auth/signup", "/v1/sales", "/v1/sales/{id}/refund", "/v1/dashboard", "/v1/receivables"] {
        assert!(doc["paths"].get(path).is_some(), "missing {path}");
    }
}

#[tokio::test]
async fn bad_input_gets_the_json_error_body() {
    let app = app().await;
    let req = Request::builder()
        .method("POST")
        .uri("/v1/auth/login")
        .header("content-type", "application/json")
        .body(Body::from("{not json"))
        .unwrap();
    let res = app.clone().oneshot(req).await.unwrap();
    assert_eq!(res.status(), StatusCode::UNPROCESSABLE_ENTITY);
    let body: Value = serde_json::from_slice(&res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(body["error"]["code"], "invalid_body");

    let token = signup(&app, "ana@padaria.com", "11.222.333/0001-81").await;
    let (status, body) = call(&app, "GET", "/v1/sales?method=boleto", Some(&token), None, None).await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(body["error"]["code"], "invalid_query");
}

#[tokio::test]
async fn login_is_rate_limited() {
    let app = app().await;
    let body = json!({"email": "ana@padaria.com", "password": "errada123"});
    for _ in 0..10 {
        let (status, _) = call(&app, "POST", "/v1/auth/login", None, Some(body.clone()), None).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
    }
    let (status, err) = call(&app, "POST", "/v1/auth/login", None, Some(body), None).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(err["error"]["code"], "too_many_requests");

    // Only auth routes are limited.
    let (status, _) = call(&app, "GET", "/health", None, None, None).await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn cors_only_allows_the_web_demo() {
    let app = app().await;
    let preflight = |origin: &'static str| {
        Request::builder()
            .method("OPTIONS")
            .uri("/v1/sales")
            .header("origin", origin)
            .header("access-control-request-method", "POST")
            .header("access-control-request-headers", "authorization,idempotency-key")
            .body(Body::empty())
            .unwrap()
    };

    let ok = app.clone().oneshot(preflight("https://augustoemiliano.github.io")).await.unwrap();
    assert_eq!(ok.headers()["access-control-allow-origin"], "https://augustoemiliano.github.io");

    let other = app.oneshot(preflight("https://evil.example")).await.unwrap();
    assert!(other.headers().get("access-control-allow-origin").is_none());
}
