use axum::Json;
use axum::extract::State;
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use utoipa::{IntoParams, ToSchema};

use crate::auth::AuthMerchant;
use crate::error::{AppResult, QueryParams};
use crate::{AppState, dates};

#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct Period {
    /// First day, YYYY-MM-DD (Brasilia). Defaults to today.
    pub from: Option<String>,
    /// Last day, inclusive. Defaults to `from`.
    pub to: Option<String>,
}

#[derive(Serialize, ToSchema, FromRow)]
pub struct MethodTotal {
    pub method: String,
    pub total_cents: i64,
    pub count: i64,
}

#[derive(Serialize, ToSchema, FromRow)]
pub struct DayTotal {
    pub date: String,
    pub total_cents: i64,
    pub count: i64,
}

#[derive(Serialize, ToSchema)]
pub struct Dashboard {
    pub from: String,
    pub to: String,
    /// Approved sales only; refunded ones are reported apart.
    pub approved_total_cents: i64,
    pub approved_count: i64,
    pub average_ticket_cents: i64,
    pub refunded_total_cents: i64,
    pub refunded_count: i64,
    pub declined_count: i64,
    pub by_method: Vec<MethodTotal>,
    pub by_day: Vec<DayTotal>,
}

#[derive(FromRow)]
struct Totals {
    approved_total: i64,
    approved_count: i64,
    refunded_total: i64,
    refunded_count: i64,
    declined_count: i64,
}

/// Sales summary for a period.
#[utoipa::path(get, path = "/v1/dashboard", params(Period), tag = "reports",
    security(("bearer" = [])),
    responses((status = 200, body = Dashboard), (status = 422, body = crate::error::ErrorBody)))]
pub async fn get(
    State(state): State<AppState>,
    AuthMerchant(merchant): AuthMerchant,
    QueryParams(p): QueryParams<Period>,
) -> AppResult<Json<Dashboard>> {
    let from = dates::parse_or(p.from.as_deref(), dates::today())?;
    let to = dates::parse_or(p.to.as_deref(), from)?;
    dates::check_range(from, to)?;
    let (from, to) = (dates::fmt(from), dates::fmt(to));

    let t: Totals = sqlx::query_as(
        "SELECT
            COALESCE(SUM(CASE WHEN status = 'approved' THEN amount_cents END), 0) AS approved_total,
            COUNT(CASE WHEN status = 'approved' THEN 1 END) AS approved_count,
            COALESCE(SUM(CASE WHEN status = 'refunded' THEN amount_cents END), 0) AS refunded_total,
            COUNT(CASE WHEN status = 'refunded' THEN 1 END) AS refunded_count,
            COUNT(CASE WHEN status = 'declined' THEN 1 END) AS declined_count
         FROM sales WHERE merchant_id = ? AND sale_date BETWEEN ? AND ?",
    )
    .bind(&merchant)
    .bind(&from)
    .bind(&to)
    .fetch_one(&state.db)
    .await?;

    let by_method: Vec<MethodTotal> = sqlx::query_as(
        "SELECT method, SUM(amount_cents) AS total_cents, COUNT(*) AS count
         FROM sales WHERE merchant_id = ? AND status = 'approved' AND sale_date BETWEEN ? AND ?
         GROUP BY method ORDER BY total_cents DESC",
    )
    .bind(&merchant)
    .bind(&from)
    .bind(&to)
    .fetch_all(&state.db)
    .await?;

    let by_day: Vec<DayTotal> = sqlx::query_as(
        "SELECT sale_date AS date, SUM(amount_cents) AS total_cents, COUNT(*) AS count
         FROM sales WHERE merchant_id = ? AND status = 'approved' AND sale_date BETWEEN ? AND ?
         GROUP BY sale_date ORDER BY sale_date",
    )
    .bind(&merchant)
    .bind(&from)
    .bind(&to)
    .fetch_all(&state.db)
    .await?;

    let average_ticket_cents = if t.approved_count > 0 { t.approved_total / t.approved_count } else { 0 };
    Ok(Json(Dashboard {
        from,
        to,
        approved_total_cents: t.approved_total,
        approved_count: t.approved_count,
        average_ticket_cents,
        refunded_total_cents: t.refunded_total,
        refunded_count: t.refunded_count,
        declined_count: t.declined_count,
        by_method,
        by_day,
    }))
}
