//! O core reproduz o que o JavaScript faz com número e texto, contra os vetores
//! gerados pelo TypeScript (`packages/core/scripts/gen-rust-sync-vectors.ts`).
#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    reason = "arquivo de teste: falhar alto é o objetivo"
)]

use std::cmp::Ordering;

use sagyou_core::{
    js_cmp, js_len, js_number_to_string, js_string_of, js_string_to_number, js_trim, money_text,
    transaction_details,
};
use serde_json::Value;

const UNDEFINED: &str = "__undefined__";

fn vetores() -> Value {
    serde_json::from_str(include_str!(
        "../../sync/tests/fixtures/sync-rust-vectors.json"
    ))
    .expect("vetores")
}

fn casos<'a>(v: &'a Value, secao: &str) -> &'a Vec<Value> {
    v[secao].as_array().expect(secao)
}

#[test]
fn numero_vira_texto_como_no_javascript() {
    let v = vetores();
    for caso in casos(&v, "jsNumberToString") {
        let bits = u64::from_str_radix(caso["bits"].as_str().unwrap(), 16).unwrap();
        let n = f64::from_bits(bits);
        assert_eq!(
            js_number_to_string(n),
            caso["text"].as_str().unwrap(),
            "bits {bits:016x}"
        );
    }
}

/// `"__undefined__"` no vetor é o `undefined` do JavaScript (JSON não o representa).
fn sem_marcador(v: &Value) -> Value {
    match v {
        Value::String(s) if s == UNDEFINED => Value::Null,
        Value::Array(a) => Value::Array(a.iter().map(sem_marcador).collect()),
        outro => outro.clone(),
    }
}

#[test]
fn string_de_um_valor_como_no_javascript() {
    let v = vetores();
    for caso in casos(&v, "jsString") {
        let valor = &caso["value"];
        let texto = if valor.as_str() == Some(UNDEFINED) {
            js_string_of(None)
        } else {
            js_string_of(Some(&sem_marcador(valor)))
        };
        assert_eq!(texto, caso["text"].as_str().unwrap(), "{valor}");
    }
}

#[test]
fn texto_de_dinheiro_igual_ao_typescript() {
    let v = vetores();
    for caso in casos(&v, "moneyText") {
        assert_eq!(
            money_text(Some(&caso["input"])),
            caso["text"].as_str().unwrap(),
            "{}",
            caso["input"]
        );
    }
    assert_eq!(money_text(None), "0");
}

#[test]
fn detalhes_de_fatura_iguais_ao_typescript() {
    let v = vetores();
    for caso in casos(&v, "transactionDetails") {
        let esperado = caso["details"].as_array().unwrap();
        assert_eq!(
            &transaction_details(Some(&caso["input"])),
            esperado,
            "{}",
            caso["input"]
        );
    }
}

#[test]
fn ordem_e_tamanho_por_unidade_utf16() {
    assert_eq!(js_cmp("ｚ", "😀"), Ordering::Greater);
    assert_eq!(js_cmp("a", "b"), Ordering::Less);
    assert_eq!(js_len("😀a"), 3);
    assert_eq!(js_trim("\u{feff} a \u{a0}\u{2028}"), "a");
    assert_eq!(js_trim("\u{85}a"), "\u{85}a");
    assert!(js_string_to_number("0x").is_nan());
}
