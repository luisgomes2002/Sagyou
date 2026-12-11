//! O que o JavaScript faz com número e texto, reproduzido para o Rust dar o mesmo
//! resultado que o `@sagyou/core` em TypeScript (que continua sendo a referência).
//! Tudo que mexe em texto ou número "como o JS" passa por aqui: nada de `str::trim`,
//! `<` de `String` ou `.len()` onde o TypeScript usa os do JavaScript.
use std::cmp::Ordering;

use serde_json::Value;

/// `String(n)` / `Number.prototype.toString()`: `1e+21`, `1.5e-7`, `-0` vira `0`.
pub fn js_number_to_string(n: f64) -> String {
    if n.is_nan() {
        return "NaN".to_string();
    }
    if n.is_infinite() {
        return if n > 0.0 { "Infinity" } else { "-Infinity" }.to_string();
    }
    if n == 0.0 {
        return "0".to_string();
    }
    ryu_js::Buffer::new().format(n).to_string()
}

/// WhiteSpace e LineTerminator do ECMAScript: o que `String.prototype.trim` tira e o
/// que `\s` casa numa regex.
pub fn js_is_space(c: char) -> bool {
    matches!(
        c,
        '\u{0009}'
            | '\u{000A}'
            | '\u{000B}'
            | '\u{000C}'
            | '\u{000D}'
            | '\u{0020}'
            | '\u{00A0}'
            | '\u{1680}'
            | '\u{2000}'
            ..='\u{200A}'
                | '\u{2028}'
                | '\u{2029}'
                | '\u{202F}'
                | '\u{205F}'
                | '\u{3000}'
                | '\u{FEFF}'
    )
}

/// `String.prototype.trim`.
pub fn js_trim(s: &str) -> &str {
    s.trim_matches(js_is_space)
}

/// A ordem de `Array.prototype.sort()` e de `<` entre strings: por unidade UTF-16.
pub fn js_cmp(a: &str, b: &str) -> Ordering {
    a.encode_utf16().cmp(b.encode_utf16())
}

/// `string.length`: unidades UTF-16.
pub fn js_len(s: &str) -> usize {
    s.encode_utf16().count()
}

/// `Number(texto)` (StringToNumber do ECMAScript).
pub fn js_string_to_number(s: &str) -> f64 {
    let t = js_trim(s);
    if t.is_empty() {
        return 0.0;
    }
    match t {
        "Infinity" | "+Infinity" => return f64::INFINITY,
        "-Infinity" => return f64::NEG_INFINITY,
        _ => {}
    }
    let bytes = t.as_bytes();
    if bytes.len() > 2 && bytes[0] == b'0' {
        let radix = match bytes[1] {
            b'x' | b'X' => 16,
            b'o' | b'O' => 8,
            b'b' | b'B' => 2,
            _ => 0,
        };
        if radix != 0 {
            return inteiro_na_base(&t[2..], radix);
        }
    }
    if decimal_valido(t) {
        t.parse::<f64>().unwrap_or(f64::NAN)
    } else {
        f64::NAN
    }
}

fn inteiro_na_base(digitos: &str, radix: u32) -> f64 {
    let mut valor: u128 = 0;
    let mut grande = false;
    let mut aproximado = 0.0_f64;
    for c in digitos.chars() {
        let Some(d) = c.to_digit(radix) else {
            return f64::NAN;
        };
        if !grande {
            match valor
                .checked_mul(u128::from(radix))
                .and_then(|v| v.checked_add(u128::from(d)))
            {
                Some(v) => valor = v,
                None => {
                    grande = true;
                    aproximado = valor as f64;
                }
            }
        }
        if grande {
            aproximado = aproximado * f64::from(radix) + f64::from(d);
        }
    }
    if grande { aproximado } else { valor as f64 }
}

/// StrDecimalLiteral: `[+-]? (dígitos [. dígitos?] | . dígitos) ([eE] [+-]? dígitos)?`.
fn decimal_valido(t: &str) -> bool {
    let b = t.as_bytes();
    let mut i = 0;
    if i < b.len() && (b[i] == b'+' || b[i] == b'-') {
        i += 1;
    }
    let inicio = i;
    while i < b.len() && b[i].is_ascii_digit() {
        i += 1;
    }
    let inteiros = i - inicio;
    let mut fracao = 0;
    if i < b.len() && b[i] == b'.' {
        i += 1;
        let f = i;
        while i < b.len() && b[i].is_ascii_digit() {
            i += 1;
        }
        fracao = i - f;
    }
    if inteiros == 0 && fracao == 0 {
        return false;
    }
    if i < b.len() && (b[i] == b'e' || b[i] == b'E') {
        i += 1;
        if i < b.len() && (b[i] == b'+' || b[i] == b'-') {
            i += 1;
        }
        let e = i;
        while i < b.len() && b[i].is_ascii_digit() {
            i += 1;
        }
        if i == e {
            return false;
        }
    }
    i == b.len()
}

/// `String(x)` de um valor JSON; `None` é o `undefined`.
pub fn js_string_of(v: Option<&Value>) -> String {
    match v {
        None => "undefined".to_string(),
        Some(Value::Null) => "null".to_string(),
        Some(Value::Bool(b)) => b.to_string(),
        Some(Value::Number(n)) => js_number_to_string(n.as_f64().unwrap_or(f64::NAN)),
        Some(Value::String(s)) => s.clone(),
        // Array.prototype.join: null e undefined viram texto vazio.
        Some(Value::Array(itens)) => itens
            .iter()
            .map(|i| match i {
                Value::Null => String::new(),
                outro => js_string_of(Some(outro)),
            })
            .collect::<Vec<_>>()
            .join(","),
        Some(Value::Object(_)) => "[object Object]".to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decimais() {
        assert_eq!(js_string_to_number("5."), 5.0);
        assert_eq!(js_string_to_number(".5"), 0.5);
        assert!(js_string_to_number(".").is_nan());
        assert!(js_string_to_number("1e").is_nan());
        assert!(js_string_to_number("inf").is_nan());
        assert!(js_string_to_number("-0x10").is_nan());
        assert_eq!(js_string_to_number("0x1f"), 31.0);
    }
}
