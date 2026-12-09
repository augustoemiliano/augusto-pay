//! Static Pix "copia e cola" (BR Code), following the EMV QRCPS layout from the
//! Banco Central Pix manual. The receiving key is fictitious, so a bank app reads
//! the code but the payment never settles.

/// Fictitious key on a reserved domain (RFC 2606). Never a real person's key.
pub const DEMO_PIX_KEY: &str = "recebimentos@example.com";
const DEMO_CITY: &str = "SAO PAULO";

pub struct Charge<'a> {
    pub key: &'a str,
    pub merchant_name: &'a str,
    pub amount_cents: i64,
    pub txid: &'a str,
}

pub fn br_code(charge: &Charge) -> String {
    let account = [field("00", "br.gov.bcb.pix"), field("01", charge.key)].concat();
    let amount = format!("{}.{:02}", charge.amount_cents / 100, charge.amount_cents % 100);
    let mut payload = [
        field("00", "01"),
        // 12 = single use, the right choice for a charge with a fixed amount.
        field("01", "12"),
        field("26", &account),
        field("52", "0000"),
        field("53", "986"),
        field("54", &amount),
        field("58", "BR"),
        field("59", &ascii_upper(charge.merchant_name, 25)),
        field("60", DEMO_CITY),
        field("62", &field("05", charge.txid)),
    ]
    .concat();
    // The CRC covers everything up to and including its own id and length ("6304").
    payload.push_str("6304");
    let crc = crc16(payload.as_bytes());
    payload.push_str(&format!("{crc:04X}"));
    payload
}

fn field(id: &str, value: &str) -> String {
    format!("{id}{:02}{value}", value.len())
}

/// Merchant name must be plain ASCII in the code; accents are folded and the rest dropped.
fn ascii_upper(s: &str, max: usize) -> String {
    let folded: String = s
        .chars()
        .map(|c| match c {
            'á' | 'à' | 'â' | 'ã' | 'Á' | 'À' | 'Â' | 'Ã' => 'A',
            'é' | 'ê' | 'É' | 'Ê' => 'E',
            'í' | 'Í' => 'I',
            'ó' | 'ô' | 'õ' | 'Ó' | 'Ô' | 'Õ' => 'O',
            'ú' | 'ü' | 'Ú' | 'Ü' => 'U',
            'ç' | 'Ç' => 'C',
            other => other.to_ascii_uppercase(),
        })
        .filter(|c| c.is_ascii_alphanumeric() || *c == ' ')
        .collect();
    let trimmed = folded.trim();
    let out: String = trimmed.chars().take(max).collect();
    if out.is_empty() { "LOJA".to_string() } else { out.trim_end().to_string() }
}

/// CRC-16/CCITT-FALSE: poly 0x1021, init 0xFFFF, as the Pix manual requires.
pub fn crc16(data: &[u8]) -> u16 {
    let mut crc: u16 = 0xFFFF;
    for &byte in data {
        crc ^= (byte as u16) << 8;
        for _ in 0..8 {
            crc = if crc & 0x8000 != 0 { (crc << 1) ^ 0x1021 } else { crc << 1 };
        }
    }
    crc
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    /// Minimal TLV reader, enough to check what the generator wrote.
    fn parse(s: &str) -> HashMap<String, String> {
        let mut out = HashMap::new();
        let mut i = 0;
        while i < s.len() {
            let id = &s[i..i + 2];
            let len: usize = s[i + 2..i + 4].parse().unwrap();
            out.insert(id.to_string(), s[i + 4..i + 4 + len].to_string());
            i += 4 + len;
        }
        out
    }

    #[test]
    fn crc_matches_the_standard_check_value() {
        assert_eq!(crc16(b"123456789"), 0x29B1);
    }

    #[test]
    fn code_has_the_fields_a_bank_app_reads() {
        let code = br_code(&Charge {
            key: DEMO_PIX_KEY,
            merchant_name: "Padaria São João",
            amount_cents: 12_550,
            txid: "AP123",
        });
        let f = parse(&code);
        assert_eq!(f["00"], "01");
        assert_eq!(f["53"], "986");
        assert_eq!(f["54"], "125.50");
        assert_eq!(f["59"], "PADARIA SAO JOAO");
        assert_eq!(parse(&f["26"])["00"], "br.gov.bcb.pix");
        assert_eq!(parse(&f["26"])["01"], DEMO_PIX_KEY);
        assert_eq!(parse(&f["62"])["05"], "AP123");

        let (body, crc) = code.split_at(code.len() - 4);
        assert_eq!(crc, format!("{:04X}", crc16(body.as_bytes())));
    }

    #[test]
    fn small_amounts_keep_two_decimals() {
        let code = br_code(&Charge { key: DEMO_PIX_KEY, merchant_name: "x", amount_cents: 5, txid: "T" });
        assert_eq!(parse(&code)["54"], "0.05");
    }
}
