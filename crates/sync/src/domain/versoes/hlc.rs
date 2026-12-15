//! Relógio lógico híbrido. Uma versão é `<ms, 15 dígitos>-<contador, 4 hex>-<aparelho>`,
//! então a comparação de texto já ordena. Cada versão nova é maior que a última vista,
//! mesmo com o relógio do sistema voltando ou o de outro aparelho adiantado: o
//! contador segura a ordem até o relógio alcançar.
use std::cmp::Ordering;

use sagyou_core::js_cmp;
use serde::Serialize;

const MAX_COUNTER: u16 = 0xffff;

/// Uma versão válida (objeto de valor: só existe se o texto casou o formato).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Hlc {
    pub ms: u64,
    pub counter: u16,
    pub device_id: String,
}

impl Hlc {
    pub fn format(&self) -> String {
        format!("{:015}-{:04x}-{}", self.ms, self.counter, self.device_id)
    }

    /// A ordem do sync: a do texto, por unidade UTF-16, como o `>` do TypeScript.
    pub fn compare(a: &str, b: &str) -> Ordering {
        js_cmp(a, b)
    }
}

/// O `.` de uma regex do JavaScript não casa terminador de linha.
fn termina_linha(c: char) -> bool {
    matches!(c, '\n' | '\r' | '\u{2028}' | '\u{2029}')
}

/// `parseHlc`: `^(\d{15})-([0-9a-f]{4})-(.+)$`.
pub fn parse_hlc(texto: &str) -> Option<Hlc> {
    let b = texto.as_bytes();
    if b.len() < 22 || b[15] != b'-' || b[20] != b'-' {
        return None;
    }
    if !b[..15].iter().all(u8::is_ascii_digit) {
        return None;
    }
    if !b[16..20]
        .iter()
        .all(|c| matches!(c, b'0'..=b'9' | b'a'..=b'f'))
    {
        return None;
    }
    let aparelho = &texto[21..];
    if aparelho.is_empty() || aparelho.chars().any(termina_linha) {
        return None;
    }
    Some(Hlc {
        ms: texto[..15].parse().ok()?,
        counter: u16::from_str_radix(&texto[16..20], 16).ok()?,
        device_id: aparelho.to_string(),
    })
}

/// `nextHlc`: a próxima versão deste aparelho depois de `last`.
pub fn next_hlc(now_ms: u64, last: Option<&str>, device_id: &str) -> String {
    let nova = |ms, counter| {
        Hlc {
            ms,
            counter,
            device_id: device_id.to_string(),
        }
        .format()
    };
    match last.and_then(parse_hlc) {
        Some(p) if now_ms <= p.ms => {
            if p.counter < MAX_COUNTER {
                nova(p.ms, p.counter + 1)
            } else {
                nova(p.ms + 1, 0)
            }
        }
        _ => nova(now_ms, 0),
    }
}
