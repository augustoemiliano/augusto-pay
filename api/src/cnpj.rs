/// Keeps only the digits of a CNPJ and checks the two verifier digits.
/// Returns the 14 digits on success.
pub fn normalize(input: &str) -> Option<String> {
    let digits: Vec<u32> = input.chars().filter_map(|c| c.to_digit(10)).collect();
    if digits.len() != 14 || digits.iter().all(|&d| d == digits[0]) {
        return None;
    }
    let check = |len: usize| {
        // Weights run 5..2 then 9..2 for the first digit, 6..2 then 9..2 for the second.
        let sum: u32 = digits[..len].iter().enumerate().map(|(i, d)| d * (2 + ((len - 1 - i) % 8) as u32)).sum();
        let rest = sum % 11;
        if rest < 2 { 0 } else { 11 - rest }
    };
    if check(12) != digits[12] || check(13) != digits[13] {
        return None;
    }
    Some(digits.iter().map(|d| char::from_digit(*d, 10).unwrap()).collect())
}

#[cfg(test)]
mod tests {
    use super::normalize;

    #[test]
    fn accepts_valid_with_or_without_mask() {
        assert_eq!(normalize("11.222.333/0001-81").as_deref(), Some("11222333000181"));
        assert_eq!(normalize("11222333000181").as_deref(), Some("11222333000181"));
    }

    #[test]
    fn rejects_bad_check_digits_length_and_repeats() {
        assert!(normalize("11.222.333/0001-82").is_none());
        assert!(normalize("1122233300018").is_none());
        assert!(normalize("00000000000000").is_none());
    }
}
