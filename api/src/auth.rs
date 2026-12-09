use std::sync::LazyLock;

use argon2::Argon2;
use argon2::password_hash::phc::PasswordHash;
use argon2::password_hash::{PasswordHasher, PasswordVerifier};
use axum::Json;
use axum::extract::{FromRequestParts, State};
use axum::http::StatusCode;
use axum::http::request::Parts;
use jsonwebtoken::{Algorithm, DecodingKey, EncodingKey, Header, Validation, decode, encode};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::error::{AppError, AppResult, JsonBody};
use crate::{AppState, cnpj, dates};

/// Tokens are short lived on purpose: the app just logs in again.
const TOKEN_TTL_SECS: i64 = 60 * 60;

pub struct JwtKeys {
    encoding: EncodingKey,
    decoding: DecodingKey,
}

impl JwtKeys {
    pub fn new(secret: &[u8]) -> Result<Self, jsonwebtoken::errors::Error> {
        Ok(Self { encoding: EncodingKey::from_secret(secret)?, decoding: DecodingKey::from_secret(secret)? })
    }
}

#[derive(Serialize, Deserialize)]
struct Claims {
    sub: String,
    iat: i64,
    exp: i64,
}

#[derive(Deserialize, ToSchema)]
pub struct SignupRequest {
    #[schema(example = "Padaria Bom Dia")]
    pub store_name: String,
    #[schema(example = "11.222.333/0001-81")]
    pub cnpj: String,
    #[schema(example = "contato@padaria.com.br")]
    pub email: String,
    pub password: String,
}

#[derive(Deserialize, ToSchema)]
pub struct LoginRequest {
    pub email: String,
    pub password: String,
}

#[derive(Serialize, ToSchema, FromRow)]
pub struct Merchant {
    pub id: String,
    pub store_name: String,
    pub cnpj: String,
    pub email: String,
}

#[derive(Serialize, ToSchema)]
pub struct Session {
    pub token: String,
    pub expires_in: i64,
    pub merchant: Merchant,
}

/// Create the store account and return a session.
#[utoipa::path(post, path = "/v1/auth/signup", request_body = SignupRequest, tag = "auth",
    responses(
        (status = 201, body = Session),
        (status = 409, description = "e-mail ou CNPJ já cadastrado", body = crate::error::ErrorBody),
        (status = 422, description = "dados inválidos", body = crate::error::ErrorBody),
    ))]
pub async fn signup(
    State(state): State<AppState>,
    JsonBody(req): JsonBody<SignupRequest>,
) -> AppResult<(StatusCode, Json<Session>)> {
    let store_name = req.store_name.trim();
    if store_name.chars().count() < 2 || store_name.chars().count() > 60 {
        return Err(AppError::invalid("invalid_store_name", "o nome da loja deve ter de 2 a 60 caracteres"));
    }
    let cnpj = cnpj::normalize(&req.cnpj).ok_or_else(|| AppError::invalid("invalid_cnpj", "CNPJ inválido"))?;
    let email = normalize_email(&req.email)?;
    check_password(&req.password)?;

    let merchant = Merchant { id: Uuid::new_v4().to_string(), store_name: store_name.to_string(), cnpj, email };
    let hash = hash_password(&req.password)?;

    let inserted = sqlx::query(
        "INSERT INTO merchants (id, store_name, cnpj, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(&merchant.id)
    .bind(&merchant.store_name)
    .bind(&merchant.cnpj)
    .bind(&merchant.email)
    .bind(&hash)
    .bind(dates::stamp(dates::now()))
    .execute(&state.db)
    .await;

    match inserted {
        Ok(_) => {}
        Err(sqlx::Error::Database(e)) if e.is_unique_violation() => {
            return Err(AppError::conflict("already_registered", "já existe uma conta com este e-mail ou CNPJ"));
        }
        Err(e) => return Err(e.into()),
    }

    let token = issue_token(&state, &merchant.id)?;
    Ok((StatusCode::CREATED, Json(Session { token, expires_in: TOKEN_TTL_SECS, merchant })))
}

/// Log in with e-mail and password.
#[utoipa::path(post, path = "/v1/auth/login", request_body = LoginRequest, tag = "auth",
    responses(
        (status = 200, body = Session),
        (status = 401, description = "e-mail ou senha incorretos", body = crate::error::ErrorBody),
    ))]
pub async fn login(State(state): State<AppState>, JsonBody(req): JsonBody<LoginRequest>) -> AppResult<Json<Session>> {
    let email = req.email.trim().to_lowercase();
    let row: Option<(String, String, String, String, String)> =
        sqlx::query_as("SELECT id, store_name, cnpj, email, password_hash FROM merchants WHERE email = ?")
            .bind(&email)
            .fetch_optional(&state.db)
            .await?;

    // Unknown e-mail still pays for a hash check, so response time doesn't reveal who has an account.
    let hash = row.as_ref().map_or(DUMMY_HASH.as_str(), |r| r.4.as_str());
    let ok = verify_password(&req.password, hash);
    let Some((id, store_name, cnpj, email, _)) = row.filter(|_| ok) else {
        return Err(AppError::InvalidCredentials);
    };

    let token = issue_token(&state, &id)?;
    Ok(Json(Session { token, expires_in: TOKEN_TTL_SECS, merchant: Merchant { id, store_name, cnpj, email } }))
}

/// The store behind the current token.
#[utoipa::path(get, path = "/v1/me", tag = "auth", security(("bearer" = [])),
    responses((status = 200, body = Merchant), (status = 401, body = crate::error::ErrorBody)))]
pub async fn me(State(state): State<AppState>, AuthMerchant(id): AuthMerchant) -> AppResult<Json<Merchant>> {
    let merchant: Merchant = sqlx::query_as("SELECT id, store_name, cnpj, email FROM merchants WHERE id = ?")
        .bind(&id)
        .fetch_optional(&state.db)
        .await?
        .ok_or(AppError::Unauthorized)?;
    Ok(Json(merchant))
}

/// Extracts the merchant id from `Authorization: Bearer <token>`.
pub struct AuthMerchant(pub String);

impl FromRequestParts<AppState> for AuthMerchant {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, Self::Rejection> {
        let token = parts
            .headers
            .get(axum::http::header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.strip_prefix("Bearer "))
            .ok_or(AppError::Unauthorized)?;
        let data = decode::<Claims>(token, &state.jwt.decoding, &Validation::new(Algorithm::HS256))
            .map_err(|_| AppError::Unauthorized)?;
        Ok(Self(data.claims.sub))
    }
}

fn issue_token(state: &AppState, merchant_id: &str) -> AppResult<String> {
    let now = dates::now().unix_timestamp();
    let claims = Claims { sub: merchant_id.to_string(), iat: now, exp: now + TOKEN_TTL_SECS };
    encode(&Header::new(Algorithm::HS256), &claims, &state.jwt.encoding).map_err(|e| AppError::Internal(e.to_string()))
}

fn normalize_email(input: &str) -> AppResult<String> {
    let email = input.trim().to_lowercase();
    let valid = email.len() <= 254
        && email.split_once('@').is_some_and(|(user, domain)| {
            !user.is_empty() && domain.contains('.') && !domain.starts_with('.') && !domain.ends_with('.')
        })
        && !email.contains(char::is_whitespace);
    if valid { Ok(email) } else { Err(AppError::invalid("invalid_email", "e-mail inválido")) }
}

pub fn check_password(password: &str) -> AppResult<()> {
    let len = password.chars().count();
    let letters = password.chars().any(char::is_alphabetic);
    let digits = password.chars().any(|c| c.is_ascii_digit());
    if !(8..=128).contains(&len) || !letters || !digits {
        return Err(AppError::invalid("weak_password", "a senha precisa de 8 a 128 caracteres, com letras e números"));
    }
    Ok(())
}

fn hash_password(password: &str) -> AppResult<String> {
    Argon2::default()
        .hash_password(password.as_bytes())
        .map(|h| h.to_string())
        .map_err(|e| AppError::Internal(format!("hash: {e}")))
}

fn verify_password(password: &str, hash: &str) -> bool {
    PasswordHash::new(hash).is_ok_and(|parsed| Argon2::default().verify_password(password.as_bytes(), &parsed).is_ok())
}

static DUMMY_HASH: LazyLock<String> = LazyLock::new(|| hash_password(&Uuid::new_v4().to_string()).expect("dummy hash"));

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn password_rules() {
        assert!(check_password("abc12345").is_ok());
        assert!(check_password("abcdefgh").is_err());
        assert!(check_password("12345678").is_err());
        assert!(check_password("ab1").is_err());
    }

    #[test]
    fn email_is_trimmed_lowercased_and_checked() {
        assert_eq!(normalize_email("  Ana@Loja.COM ").unwrap(), "ana@loja.com");
        assert!(normalize_email("ana@loja").is_err());
        assert!(normalize_email("@loja.com").is_err());
        assert!(normalize_email("a na@loja.com").is_err());
    }

    #[test]
    fn hash_roundtrip() {
        let h = hash_password("abc12345").unwrap();
        assert!(verify_password("abc12345", &h));
        assert!(!verify_password("abc12346", &h));
        assert!(!verify_password("abc12345", "not-a-hash"));
    }
}
