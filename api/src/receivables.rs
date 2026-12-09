use axum::Json;
use axum::extract::State;
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use time::{Date, Duration};
use utoipa::{IntoParams, ToSchema};

use crate::auth::AuthMerchant;
use crate::error::{AppResult, QueryParams};
use crate::sales::Method;
use crate::{AppState, dates};

/// When the merchant gets the money: Pix the same day, debit the next day,
/// credit one installment every 30 days. Leftover cents go to the first installment.
pub fn schedule(method: Method, installments: u8, amount_cents: i64, sale_date: Date) -> Vec<(u8, i64, Date)> {
    match method {
        Method::Pix => vec![(1, amount_cents, sale_date)],
        Method::Debit => vec![(1, amount_cents, sale_date + Duration::days(1))],
        Method::Credit => {
            let n = i64::from(installments.max(1));
            let base = amount_cents / n;
            let rest = amount_cents % n;
            (1..=installments.max(1))
                .map(|i| {
                    let cents = if i == 1 { base + rest } else { base };
                    (i, cents, sale_date + Duration::days(30 * i64::from(i)))
                })
                .collect()
        }
    }
}

#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct Period {
    /// First day, YYYY-MM-DD (Brasilia). Defaults to today.
    pub from: Option<String>,
    /// Last day, inclusive. Defaults to 60 days after `from`.
    pub to: Option<String>,
}

#[derive(Serialize, ToSchema, FromRow)]
pub struct ReceivableDay {
    pub date: String,
    pub total_cents: i64,
    pub count: i64,
}

#[derive(Serialize, ToSchema)]
pub struct Receivables {
    pub from: String,
    pub to: String,
    pub total_cents: i64,
    pub days: Vec<ReceivableDay>,
}

/// Money still to come in, grouped by day.
#[utoipa::path(get, path = "/v1/receivables", params(Period), tag = "reports",
    security(("bearer" = [])),
    responses((status = 200, body = Receivables)))]
pub async fn list(
    State(state): State<AppState>,
    AuthMerchant(merchant): AuthMerchant,
    QueryParams(p): QueryParams<Period>,
) -> AppResult<Json<Receivables>> {
    let from = dates::parse_or(p.from.as_deref(), dates::today())?;
    let to = dates::parse_or(p.to.as_deref(), from + Duration::days(60))?;
    dates::check_range(from, to)?;

    let days: Vec<ReceivableDay> = sqlx::query_as(
        "SELECT due_date AS date, SUM(amount_cents) AS total_cents, COUNT(*) AS count
         FROM receivables
         WHERE merchant_id = ? AND status = 'scheduled' AND due_date BETWEEN ? AND ?
         GROUP BY due_date ORDER BY due_date",
    )
    .bind(&merchant)
    .bind(dates::fmt(from))
    .bind(dates::fmt(to))
    .fetch_all(&state.db)
    .await?;

    let total_cents = days.iter().map(|d| d.total_cents).sum();
    Ok(Json(Receivables { from: dates::fmt(from), to: dates::fmt(to), total_cents, days }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::macros::date;

    #[test]
    fn credit_splits_and_spreads_every_30_days() {
        let s = schedule(Method::Credit, 3, 10_000, date!(2026 - 12 - 01));
        assert_eq!(
            s,
            vec![
                (1, 3_334, date!(2026 - 12 - 31)),
                (2, 3_333, date!(2027 - 01 - 30)),
                (3, 3_333, date!(2027 - 03 - 01)),
            ]
        );
        assert_eq!(s.iter().map(|x| x.1).sum::<i64>(), 10_000);
    }

    #[test]
    fn debit_next_day_pix_same_day() {
        let d = date!(2026 - 12 - 31);
        assert_eq!(schedule(Method::Debit, 1, 500, d), vec![(1, 500, date!(2027 - 01 - 01))]);
        assert_eq!(schedule(Method::Pix, 1, 500, d), vec![(1, 500, d)]);
    }
}
