//! O JSON canônico e o hash que decide se um registro mudou. Precisa dar o mesmo texto
//! que o `canonicalJson` do TypeScript, que usa o `JSON.stringify`: chaves por unidade
//! UTF-16, números do JavaScript e os escapes do `JSON.stringify`, não os do serde.
use std::fmt::Write as _;

use sagyou_core::{js_cmp, js_number_to_string};
use serde_json::{Map, Value};
use sha2::{Digest, Sha256};

use super::tipos::ContentHash;

/// `JSON.stringify` de um texto.
fn json_string(s: &str, saida: &mut String) {
    saida.push('"');
    for c in s.chars() {
        match c {
            '"' => saida.push_str("\\\""),
            '\\' => saida.push_str("\\\\"),
            '\u{8}' => saida.push_str("\\b"),
            '\u{c}' => saida.push_str("\\f"),
            '\n' => saida.push_str("\\n"),
            '\r' => saida.push_str("\\r"),
            '\t' => saida.push_str("\\t"),
            c if (c as u32) < 0x20 => {
                let _ = write!(saida, "\\u{:04x}", c as u32);
            }
            c => saida.push(c),
        }
    }
    saida.push('"');
}

fn escrever(v: &Value, saida: &mut String) {
    match v {
        Value::Array(itens) => {
            saida.push('[');
            for (i, item) in itens.iter().enumerate() {
                if i > 0 {
                    saida.push(',');
                }
                escrever(item, saida);
            }
            saida.push(']');
        }
        Value::Object(mapa) => {
            let mut chaves: Vec<&String> = mapa.keys().collect();
            chaves.sort_by(|a, b| js_cmp(a, b));
            saida.push('{');
            for (i, chave) in chaves.into_iter().enumerate() {
                if i > 0 {
                    saida.push(',');
                }
                json_string(chave, saida);
                saida.push(':');
                escrever(&mapa[chave], saida);
            }
            saida.push('}');
        }
        Value::Null => saida.push_str("null"),
        Value::Bool(b) => saida.push_str(if *b { "true" } else { "false" }),
        Value::Number(n) => match n.as_f64() {
            // JSON.stringify(NaN) e de ±Infinity é `null` (não vem de JSON, mas por via das dúvidas).
            Some(f) if f.is_finite() => saida.push_str(&js_number_to_string(f)),
            _ => saida.push_str("null"),
        },
        Value::String(s) => json_string(s, saida),
    }
}

/// `canonicalJson`: objetos com as chaves ordenadas, o resto como o `JSON.stringify`.
pub fn canonical_json(v: &Value) -> String {
    let mut saida = String::new();
    escrever(v, &mut saida);
    saida
}

/// `hashPayload`: o `updatedAt` fica no payload mas fora do hash, porque o renderer o
/// atualiza no pai quando um filho muda, e isso sozinho não é uma edição do pai.
pub fn hash_payload(payload: &Map<String, Value>) -> ContentHash {
    let mut conteudo = payload.clone();
    conteudo.remove("updatedAt");
    let digest = Sha256::digest(canonical_json(&Value::Object(conteudo)).as_bytes());
    let mut hex = String::with_capacity(64);
    for b in digest {
        let _ = write!(hex, "{b:02x}");
    }
    ContentHash::from_hex_unchecked(hex)
}
