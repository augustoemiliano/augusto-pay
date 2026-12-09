use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, SqliteConnection};
use time::Duration;
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

use crate::acquirer::{self, Decision};
use crate::auth::AuthMerchant;
use crate::error::{AppError, AppResult, JsonBody, QueryParams};
use crate::{AppState, dates, pix, receivables};

pub const MAX_AMOUNT_CENTS: i64 = 9_999_999; // R$ 99.999,99
const MIN_INSTALLMENT_CENTS: i64 = 500; // R$ 5,00 per installment
const PIX_TTL_MINUTES: i64 = 5;
const REFUND_WINDOW_DAYS: i64 = 90;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum Method {
    Credit,
    Debit,
    Pix,
}

impl Method {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Credit => "credit",
            Self::Debit => "debit",
            Self::Pix => "pix",
        }
    }

    fn parse(s: &str) -> Option<Self> {
        match s {
            "credit" => Some(Self::Credit),
            "debit" => Some(Self::Debit),
            "pix" => Some(Self::Pix),
            _ => None,
        }
    }
}

#[derive(Deserialize, ToSchema)]
pub struct CreateSale {
    /// Amount in cents. Card outcomes are picked by the cents: ,51 ,52 ,53 decline.
    #[schema(example = 12500)]
    pub amount_cents: i64,
    pub method: Method,
    /// Credit only, 1 to 12. Defaults to 1.
    pub installments: Option<u8>,
}

#[derive(Serialize, ToSchema)]
pub struct PixCharge {
    pub txid: String,
    /// "Copia e cola" code; the app renders it as a QR code.
    pub br_code: String,
    pub expires_at: String,
}

#[derive(Serialize, ToSchema)]
pub struct Sale {
    pub id: String,
    pub amount_cents: i64,
    pub method: Method,
    pub installments: u8,
    /// approved, declined, pending (Pix waiting), expired or refunded.
    pub status: String,
    pub decline_reason: Option<String>,
    pub nsu: String,
    pub auth_code: Option<String>,
    pub pix: Option<PixCharge>,
    pub created_at: String,
    pub refunded_at: Option<String>,
}

#[derive(FromRow)]
struct SaleRow {
    id: String,
    amount_cents: i64,
    method: String,
    installments: i64,
    status: String,
    decline_reason: Option<String>,
    nsu: String,
    auth_code: Option<String>,
    pix_txid: Option<String>,
    pix_br_code: Option<String>,
    pix_expires_at: Option<String>,
    created_at: String,
    refunded_at: Option<String>,
}

impl From<SaleRow> for Sale {
    fn from(r: SaleRow) -> Self {
        let pix = match (r.pix_txid, r.pix_br_code, r.pix_expires_at) {
            (Some(txid), Some(br_code), Some(expires_at)) => Some(PixCharge { txid, br_code, expires_at }),
            _ => None,
        };
        Self {
            id: r.id,
            amount_cents: r.amount_cents,
            method: Method::parse(&r.method).unwrap_or(Method::Credit),
            installments: u8::try_from(r.installments).unwrap_or(1),
            status: r.status,
            decline_reason: r.decline_reason,
            nsu: r.nsu,
            auth_code: r.auth_code,
            pix,
            created_at: r.created_at,
            refunded_at: r.refunded_at,
        }
    }
}

// A macro instead of a const so every query stays a static string (sqlx refuses runtime-built SQL).
macro_rules! sale_columns {
    () => {
        "id, amount_cents, method, installments, status, decline_reason, nsu, auth_code, \
         pix_txid, pix_br_code, pix_expires_at, created_at, refunded_at"
    };
}

/// Charge a sale. Cards are decided on the spot; Pix comes back `pending` with a BR Code.
///
/// Send an `Idempotency-Key` header: a retry with the same key returns the first
/// sale (200) instead of charging twice.
#[utoipa::path(post, path = "/v1/sales", request_body = CreateSale, tag = "sales",
    security(("bearer" = [])),
    params(("Idempotency-Key" = Option<String>, Header, description = "Up to 64 characters")),
    responses(
        (status = 201, description = "venda criada (aprovada, recusada ou Pix pendente)", body = Sale),
        (status = 200, description = "mesma chave de idempotência: venda original", body = Sale),
        (status = 422, body = crate::error::ErrorBody),
    ))]
pub async fn create(
    State(state): State<AppState>,
    AuthMerchant(merchant): AuthMerchant,
    headers: HeaderMap,
    JsonBody(req): JsonBody<CreateSale>,
) -> AppResult<(StatusCode, Json<Sale>)> {
    let installments = validate(&req)?;
    let key = idempotency_key(&headers)?;

    if let Some(key) = &key
        && let Some(existing) = find_by_key(&state, &merchant, key).await?
    {
        if existing.amount_cents != req.amount_cents
            || existing.method != req.method
            || existing.installments != installments
        {
            return Err(AppError::invalid("idempotency_mismatch", "esta chave já foi usada com outros dados"));
        }
        return Ok((StatusCode::OK, Json(existing)));
    }

    let now = dates::now();
    let id = Uuid::new_v4().to_string();
    let nsu = acquirer::digits(9);
    let sale_date = dates::local_date(now);

    let (status, decline_reason, auth_code, pix_charge) = match req.method {
        Method::Pix => {
            let txid = format!("AP{}", Uuid::new_v4().simple())[..25].to_uppercase();
            let store: (String,) = sqlx::query_as("SELECT store_name FROM merchants WHERE id = ?")
                .bind(&merchant)
                .fetch_one(&state.db)
                .await?;
            let br_code = pix::br_code(&pix::Charge {
                key: pix::DEMO_PIX_KEY,
                merchant_name: &store.0,
                amount_cents: req.amount_cents,
                txid: &txid,
            });
            let expires_at = dates::stamp(now + Duration::minutes(PIX_TTL_MINUTES));
            ("pending", None, None, Some(PixCharge { txid, br_code, expires_at }))
        }
        _ => match acquirer::authorize(req.amount_cents) {
            Decision::Approved { auth_code } => ("approved", None, Some(auth_code), None),
            Decision::Declined { reason } => ("declined", Some(reason), None, None),
        },
    };

    let mut tx = state.db.begin().await?;
    let inserted = sqlx::query(
        "INSERT INTO sales (id, merchant_id, amount_cents, method, installments, status, decline_reason, nsu, auth_code,
            pix_txid, pix_br_code, pix_expires_at, idempotency_key, sale_date, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&merchant)
    .bind(req.amount_cents)
    .bind(req.method.as_str())
    .bind(i64::from(installments))
    .bind(status)
    .bind(decline_reason)
    .bind(&nsu)
    .bind(&auth_code)
    .bind(pix_charge.as_ref().map(|p| &p.txid))
    .bind(pix_charge.as_ref().map(|p| &p.br_code))
    .bind(pix_charge.as_ref().map(|p| &p.expires_at))
    .bind(&key)
    .bind(dates::fmt(sale_date))
    .bind(dates::stamp(now))
    .execute(&mut *tx)
    .await;

    match inserted {
        Ok(_) => {}
        // Two requests with the same key raced; the other one won, so answer with its sale.
        Err(sqlx::Error::Database(e)) if e.is_unique_violation() && key.is_some() => {
            drop(tx);
            let existing =
                find_by_key(&state, &merchant, key.as_deref().unwrap_or_default()).await?.ok_or(AppError::NotFound)?;
            return Ok((StatusCode::OK, Json(existing)));
        }
        Err(e) => return Err(e.into()),
    }

    if status == "approved" {
        schedule_receivables(&mut tx, &id, &merchant, req.method, installments, req.amount_cents, sale_date).await?;
    }
    tx.commit().await?;

    let sale = fetch(&state, &merchant, &id).await?;
    Ok((StatusCode::CREATED, Json(sale)))
}

#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct SaleFilter {
    pub method: Option<Method>,
    /// approved, declined, pending, expired or refunded.
    pub status: Option<String>,
    /// First day, YYYY-MM-DD (Brasilia).
    pub from: Option<String>,
    /// Last day, inclusive.
    pub to: Option<String>,
    /// Page size, 1 to 100. Defaults to 50.
    pub limit: Option<i64>,
    /// `next_cursor` from the previous page.
    pub cursor: Option<String>,
}

#[derive(Serialize, ToSchema)]
pub struct SalePage {
    pub items: Vec<Sale>,
    /// Pass as `cursor` to get the next page; null on the last page.
    pub next_cursor: Option<String>,
}

/// Sales, newest first.
#[utoipa::path(get, path = "/v1/sales", params(SaleFilter), tag = "sales",
    security(("bearer" = [])),
    responses((status = 200, body = SalePage), (status = 422, body = crate::error::ErrorBody)))]
pub async fn list(
    State(state): State<AppState>,
    AuthMerchant(merchant): AuthMerchant,
    QueryParams(f): QueryParams<SaleFilter>,
) -> AppResult<Json<SalePage>> {
    expire_pix(&state, &merchant).await?;

    let limit = f.limit.unwrap_or(50);
    if !(1..=100).contains(&limit) {
        return Err(AppError::invalid("invalid_limit", "limit vai de 1 a 100"));
    }
    if let Some(s) = &f.status
        && !["approved", "declined", "pending", "expired", "refunded"].contains(&s.as_str())
    {
        return Err(AppError::invalid("invalid_status", "status desconhecido"));
    }
    let from = f.from.as_deref().map(|s| dates::parse_or(Some(s), dates::today())).transpose()?;
    let to = f.to.as_deref().map(|s| dates::parse_or(Some(s), dates::today())).transpose()?;
    if let (Some(a), Some(b)) = (from, to) {
        dates::check_range(a, b)?;
    }
    if let Some(c) = &f.cursor {
        dates::parse_stamp(c).ok_or_else(|| AppError::invalid("invalid_cursor", "cursor inválido"))?;
    }

    // Optional filters are written as "? IS NULL OR ...", so the query text never changes.
    let sql = concat!(
        "SELECT ",
        sale_columns!(),
        " FROM sales
         WHERE merchant_id = ?
           AND (? IS NULL OR method = ?)
           AND (? IS NULL OR status = ?)
           AND (? IS NULL OR sale_date >= ?)
           AND (? IS NULL OR sale_date <= ?)
           AND (? IS NULL OR created_at < ?)
         ORDER BY created_at DESC, id DESC
         LIMIT ?"
    );
    let method = f.method.map(Method::as_str);
    let from = from.map(dates::fmt);
    let to = to.map(dates::fmt);
    let rows: Vec<SaleRow> = sqlx::query_as(sql)
        .bind(&merchant)
        .bind(method)
        .bind(method)
        .bind(&f.status)
        .bind(&f.status)
        .bind(&from)
        .bind(&from)
        .bind(&to)
        .bind(&to)
        .bind(&f.cursor)
        .bind(&f.cursor)
        .bind(limit + 1)
        .fetch_all(&state.db)
        .await?;

    let mut items: Vec<Sale> = rows.into_iter().map(Sale::from).collect();
    let next_cursor = if items.len() as i64 > limit {
        items.truncate(limit as usize);
        items.last().map(|s| s.created_at.clone())
    } else {
        None
    };
    Ok(Json(SalePage { items, next_cursor }))
}

/// One sale.
#[utoipa::path(get, path = "/v1/sales/{id}", tag = "sales", security(("bearer" = [])),
    params(("id" = String, Path)),
    responses((status = 200, body = Sale), (status = 404, body = crate::error::ErrorBody)))]
pub async fn get(
    State(state): State<AppState>,
    AuthMerchant(merchant): AuthMerchant,
    Path(id): Path<String>,
) -> AppResult<Json<Sale>> {
    expire_pix(&state, &merchant).await?;
    Ok(Json(fetch(&state, &merchant, &id).await?))
}

/// Full refund of an approved sale, up to 90 days after it. Future receivables are canceled.
#[utoipa::path(post, path = "/v1/sales/{id}/refund", tag = "sales", security(("bearer" = [])),
    params(("id" = String, Path)),
    responses(
        (status = 200, body = Sale),
        (status = 404, body = crate::error::ErrorBody),
        (status = 409, description = "venda não pode ser estornada", body = crate::error::ErrorBody),
    ))]
pub async fn refund(
    State(state): State<AppState>,
    AuthMerchant(merchant): AuthMerchant,
    Path(id): Path<String>,
) -> AppResult<Json<Sale>> {
    let sale = fetch(&state, &merchant, &id).await?;
    if sale.status != "approved" {
        return Err(AppError::conflict("not_refundable", "só vendas aprovadas podem ser estornadas"));
    }
    let created = dates::parse_stamp(&sale.created_at).ok_or_else(|| AppError::Internal("bad created_at".into()))?;
    if dates::now() - created > Duration::days(REFUND_WINDOW_DAYS) {
        return Err(AppError::conflict(
            "refund_window_closed",
            format!("o prazo de estorno é de {REFUND_WINDOW_DAYS} dias"),
        ));
    }

    let mut tx = state.db.begin().await?;
    // The status check in the WHERE makes a double refund a no-op instead of a second refund.
    let updated = sqlx::query("UPDATE sales SET status = 'refunded', refunded_at = ? WHERE id = ? AND merchant_id = ? AND status = 'approved'")
        .bind(dates::stamp(dates::now()))
        .bind(&id)
        .bind(&merchant)
        .execute(&mut *tx)
        .await?;
    if updated.rows_affected() == 0 {
        return Err(AppError::conflict("not_refundable", "a venda já foi estornada"));
    }
    sqlx::query("UPDATE receivables SET status = 'canceled' WHERE sale_id = ? AND status = 'scheduled'")
        .bind(&id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;

    Ok(Json(fetch(&state, &merchant, &id).await?))
}

/// Demo only: plays the bank's side and marks a pending Pix as paid.
#[utoipa::path(post, path = "/v1/sales/{id}/pix/simulate-payment", tag = "sales", security(("bearer" = [])),
    params(("id" = String, Path)),
    responses(
        (status = 200, body = Sale),
        (status = 404, body = crate::error::ErrorBody),
        (status = 409, description = "Pix expirado ou já pago", body = crate::error::ErrorBody),
    ))]
pub async fn simulate_pix_payment(
    State(state): State<AppState>,
    AuthMerchant(merchant): AuthMerchant,
    Path(id): Path<String>,
) -> AppResult<Json<Sale>> {
    expire_pix(&state, &merchant).await?;
    let sale = fetch(&state, &merchant, &id).await?;
    match sale.status.as_str() {
        "pending" => {}
        "expired" => return Err(AppError::conflict("pix_expired", "a cobrança Pix expirou")),
        _ => return Err(AppError::conflict("pix_not_pending", "esta venda não tem Pix aguardando pagamento")),
    }

    let today = dates::today();
    let mut tx = state.db.begin().await?;
    let updated =
        sqlx::query("UPDATE sales SET status = 'approved' WHERE id = ? AND merchant_id = ? AND status = 'pending'")
            .bind(&id)
            .bind(&merchant)
            .execute(&mut *tx)
            .await?;
    if updated.rows_affected() == 0 {
        return Err(AppError::conflict("pix_not_pending", "esta venda não tem Pix aguardando pagamento"));
    }
    schedule_receivables(&mut tx, &id, &merchant, Method::Pix, 1, sale.amount_cents, today).await?;
    tx.commit().await?;

    Ok(Json(fetch(&state, &merchant, &id).await?))
}

async fn schedule_receivables(
    conn: &mut SqliteConnection,
    sale_id: &str,
    merchant: &str,
    method: Method,
    installments: u8,
    amount_cents: i64,
    sale_date: time::Date,
) -> AppResult<()> {
    for (n, cents, due) in receivables::schedule(method, installments, amount_cents, sale_date) {
        sqlx::query(
            "INSERT INTO receivables (id, sale_id, merchant_id, installment, amount_cents, due_date, status)
             VALUES (?, ?, ?, ?, ?, ?, 'scheduled')",
        )
        .bind(Uuid::new_v4().to_string())
        .bind(sale_id)
        .bind(merchant)
        .bind(i64::from(n))
        .bind(cents)
        .bind(dates::fmt(due))
        .execute(&mut *conn)
        .await?;
    }
    Ok(())
}

/// Pending Pix charges past their deadline become `expired`. Done on read, so no background job is needed.
async fn expire_pix(state: &AppState, merchant: &str) -> AppResult<()> {
    sqlx::query(
        "UPDATE sales SET status = 'expired' WHERE merchant_id = ? AND status = 'pending' AND pix_expires_at < ?",
    )
    .bind(merchant)
    .bind(dates::stamp(dates::now()))
    .execute(&state.db)
    .await?;
    Ok(())
}

async fn fetch(state: &AppState, merchant: &str, id: &str) -> AppResult<Sale> {
    let row: SaleRow =
        sqlx::query_as(concat!("SELECT ", sale_columns!(), " FROM sales WHERE id = ? AND merchant_id = ?"))
            .bind(id)
            .bind(merchant)
            .fetch_optional(&state.db)
            .await?
            .ok_or(AppError::NotFound)?;
    Ok(row.into())
}

async fn find_by_key(state: &AppState, merchant: &str, key: &str) -> AppResult<Option<Sale>> {
    let row: Option<SaleRow> = sqlx::query_as(concat!(
        "SELECT ",
        sale_columns!(),
        " FROM sales WHERE merchant_id = ? AND idempotency_key = ?"
    ))
    .bind(merchant)
    .bind(key)
    .fetch_optional(&state.db)
    .await?;
    Ok(row.map(Sale::from))
}

fn validate(req: &CreateSale) -> AppResult<u8> {
    if !(1..=MAX_AMOUNT_CENTS).contains(&req.amount_cents) {
        return Err(AppError::invalid("invalid_amount", "o valor vai de R$ 0,01 a R$ 99.999,99"));
    }
    let installments = req.installments.unwrap_or(1);
    match req.method {
        Method::Credit => {
            if !(1..=12).contains(&installments) {
                return Err(AppError::invalid("invalid_installments", "parcelas vão de 1 a 12"));
            }
            if installments > 1 && req.amount_cents / i64::from(installments) < MIN_INSTALLMENT_CENTS {
                return Err(AppError::invalid(
                    "invalid_installments",
                    "cada parcela precisa ser de pelo menos R$ 5,00",
                ));
            }
        }
        Method::Debit | Method::Pix if installments != 1 => {
            return Err(AppError::invalid("invalid_installments", "débito e Pix são sempre à vista"));
        }
        _ => {}
    }
    Ok(installments)
}

fn idempotency_key(headers: &HeaderMap) -> AppResult<Option<String>> {
    let Some(value) = headers.get("idempotency-key") else { return Ok(None) };
    let key = value
        .to_str()
        .map_err(|_| AppError::invalid("invalid_idempotency_key", "chave de idempotência inválida"))?
        .trim();
    if key.is_empty() || key.len() > 64 {
        return Err(AppError::invalid(
            "invalid_idempotency_key",
            "a chave de idempotência deve ter de 1 a 64 caracteres",
        ));
    }
    Ok(Some(key.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn req(amount_cents: i64, method: Method, installments: Option<u8>) -> CreateSale {
        CreateSale { amount_cents, method, installments }
    }

    #[test]
    fn validation_rules() {
        assert_eq!(validate(&req(12_500, Method::Credit, Some(3))).unwrap(), 3);
        assert_eq!(validate(&req(100, Method::Pix, None)).unwrap(), 1);
        assert!(validate(&req(0, Method::Debit, None)).is_err());
        assert!(validate(&req(MAX_AMOUNT_CENTS + 1, Method::Debit, None)).is_err());
        assert!(validate(&req(10_000, Method::Credit, Some(13))).is_err());
        assert!(
            validate(&req(1_000, Method::Credit, Some(3))).is_err(),
            "R$ 3,33 per installment is below the minimum"
        );
        assert!(validate(&req(10_000, Method::Debit, Some(2))).is_err());
    }
}
