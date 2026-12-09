//! Stand-in for a card acquirer. Outcomes depend only on the cents, like the
//! test cards of real gateways, so every demo path can be shown on purpose.
//!
//! | cents | result               |
//! |-------|----------------------|
//! | ,51   | insufficient_funds   |
//! | ,52   | card_blocked         |
//! | ,53   | expired_card         |
//! | other | approved             |

use rand::RngExt;

#[derive(Debug, PartialEq)]
pub enum Decision {
    Approved { auth_code: String },
    Declined { reason: &'static str },
}

pub fn authorize(amount_cents: i64) -> Decision {
    match amount_cents % 100 {
        51 => Decision::Declined { reason: "insufficient_funds" },
        52 => Decision::Declined { reason: "card_blocked" },
        53 => Decision::Declined { reason: "expired_card" },
        _ => Decision::Approved { auth_code: digits(6) },
    }
}

/// Random numeric string, used for NSU and authorization codes.
pub fn digits(n: usize) -> String {
    let mut rng = rand::rng();
    (0..n).map(|_| char::from(b'0' + rng.random_range(0..10u8))).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cents_pick_the_outcome() {
        assert_eq!(authorize(10_051), Decision::Declined { reason: "insufficient_funds" });
        assert_eq!(authorize(52), Decision::Declined { reason: "card_blocked" });
        assert_eq!(authorize(1_053), Decision::Declined { reason: "expired_card" });
        assert!(matches!(authorize(12_500), Decision::Approved { auth_code } if auth_code.len() == 6));
    }
}
