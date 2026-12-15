//! `moneyText` e `transactionDetails` do `packages/core/src/money-text.ts`: o texto
//! canônico de um valor de dinheiro (número legado ou texto) e os itens de uma fatura,
//! como o SQLite grava. Só formata: nenhuma conta de dinheiro acontece aqui.
use serde_json::{Map, Value};

use crate::js::{js_number_to_string, js_string_to_number, js_trim};

/// Valor monetário (número legado ou texto) → texto decimal canônico; o resto é `"0"`.
pub fn money_text(v: Option<&Value>) -> String {
    match v {
        Some(Value::Number(n)) => match n.as_f64() {
            Some(f) if f.is_finite() => js_number_to_string(f),
            _ => "0".to_string(),
        },
        Some(Value::String(s)) => {
            let t = js_trim(s);
            if t.is_empty() {
                return "0".to_string();
            }
            let n = js_string_to_number(t);
            if n.is_finite() {
                js_number_to_string(n)
            } else {
                "0".to_string()
            }
        }
        _ => "0".to_string(),
    }
}

fn data_valida(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() == 10
        && b[4] == b'-'
        && b[7] == b'-'
        && b.iter()
            .enumerate()
            .all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit())
}

/// Os itens de uma fatura (lista ou o JSON dela em texto), só os que têm `id` e
/// `description` em texto, com o dinheiro canônico.
pub fn transaction_details(v: Option<&Value>) -> Vec<Value> {
    let lido;
    let lista = match v {
        Some(Value::String(texto)) => {
            lido = serde_json::from_str::<Value>(texto).unwrap_or(Value::Array(Vec::new()));
            &lido
        }
        Some(outro) => outro,
        None => return Vec::new(),
    };
    let Some(itens) = lista.as_array() else {
        return Vec::new();
    };
    itens
        .iter()
        .filter_map(|item| {
            let item = item.as_object()?;
            let id = item.get("id")?.as_str()?;
            let descricao = item.get("description")?.as_str()?;
            let mut saida = Map::new();
            saida.insert("id".into(), Value::String(id.to_string()));
            saida.insert("description".into(), Value::String(descricao.to_string()));
            saida.insert(
                "amount".into(),
                Value::String(money_text(item.get("amount"))),
            );
            if let Some(categoria) = item.get("category").and_then(Value::as_str) {
                let t = js_trim(categoria);
                if !t.is_empty() {
                    saida.insert("category".into(), Value::String(t.to_string()));
                }
            }
            if let Some(data) = item.get("date").and_then(Value::as_str)
                && data_valida(data)
            {
                saida.insert("date".into(), Value::String(data.to_string()));
            }
            if let Some(ligada) = item.get("linkedTransactionId").and_then(Value::as_str)
                && !ligada.is_empty()
            {
                saida.insert(
                    "linkedTransactionId".into(),
                    Value::String(ligada.to_string()),
                );
            }
            Some(Value::Object(saida))
        })
        .collect()
}
