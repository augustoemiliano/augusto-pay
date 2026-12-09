//! The merchant thinks in Brasilia days. Brazil has had no daylight saving since
//! 2019, so a fixed UTC-3 offset is exact.

use time::macros::{format_description, offset};
use time::{Date, OffsetDateTime, UtcOffset};

use crate::error::{AppError, AppResult};

pub const BRT: UtcOffset = offset!(-3);
const DAY: &[time::format_description::BorrowedFormatItem<'static>] = format_description!("[year]-[month]-[day]");
// Fixed width UTC, so stored timestamps sort correctly as plain text.
const STAMP: &[time::format_description::BorrowedFormatItem<'static>] =
    format_description!("[year]-[month]-[day]T[hour]:[minute]:[second].[subsecond digits:6]Z");

/// Longest period a report may cover, so one request can't scan years of data.
pub const MAX_RANGE_DAYS: i64 = 400;

pub fn now() -> OffsetDateTime {
    OffsetDateTime::now_utc()
}

pub fn today() -> Date {
    now().to_offset(BRT).date()
}

pub fn local_date(at: OffsetDateTime) -> Date {
    at.to_offset(BRT).date()
}

pub fn fmt(d: Date) -> String {
    d.format(DAY).expect("date always formats")
}

pub fn stamp(at: OffsetDateTime) -> String {
    at.to_offset(UtcOffset::UTC).format(STAMP).expect("timestamp always formats")
}

pub fn parse_stamp(s: &str) -> Option<OffsetDateTime> {
    time::PrimitiveDateTime::parse(s, STAMP).ok().map(|t| t.assume_utc())
}

pub fn parse_or(input: Option<&str>, default: Date) -> AppResult<Date> {
    match input {
        None => Ok(default),
        Some(s) => {
            Date::parse(s, DAY).map_err(|_| AppError::invalid("invalid_date", "use a data no formato AAAA-MM-DD"))
        }
    }
}

pub fn check_range(from: Date, to: Date) -> AppResult<()> {
    if to < from {
        return Err(AppError::invalid("invalid_range", "a data final é antes da inicial"));
    }
    if (to - from).whole_days() > MAX_RANGE_DAYS {
        return Err(AppError::invalid("invalid_range", format!("o período pode ter no máximo {MAX_RANGE_DAYS} dias")));
    }
    Ok(())
}
