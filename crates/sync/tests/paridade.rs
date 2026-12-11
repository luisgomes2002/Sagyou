//! O crate sync dá o mesmo resultado que o sync do TypeScript: contra o
//! `sync-vectors.json` (intocável, lido onde está) e contra os vetores gerados pelo
//! TypeScript (`packages/core/scripts/gen-rust-sync-vectors.ts`).
#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    reason = "arquivo de teste: falhar alto é o objetivo"
)]

use sagyou_sync::{canonical_json, extract_data_records, extract_memory_records, hash_payload};
use serde_json::{Map, Value};

fn legado() -> Value {
    serde_json::from_str(include_str!(
        "../../../packages/core/src/__tests__/fixtures/sync-vectors.json"
    ))
    .expect("sync-vectors.json")
}

fn novos() -> Value {
    serde_json::from_str(include_str!("fixtures/sync-rust-vectors.json"))
        .expect("sync-rust-vectors.json")
}

fn objeto(v: &Value) -> Map<String, Value> {
    v.as_object().expect("objeto").clone()
}

// ── Registros e hash ─────────────────────────────────────────────────────────

#[test]
fn extrai_os_mesmos_registros_do_desktop_antigo() {
    let v = legado();
    let registros = serde_json::to_value(extract_data_records(&v["source"])).unwrap();
    assert_eq!(registros, v["dataRecords"]);
    let memorias = serde_json::to_value(extract_memory_records(&v["memories"])).unwrap();
    assert_eq!(memorias, v["memoryRecords"]);
}

#[test]
fn os_32_hashes_do_desktop_antigo() {
    let v = legado();
    let casos = v["payloadHashes"].as_array().unwrap();
    assert_eq!(casos.len(), 32);
    for caso in casos {
        assert_eq!(
            hash_payload(&objeto(&caso["payload"])).as_str(),
            caso["hash"].as_str().unwrap()
        );
    }
}

#[test]
fn json_canonico_e_hash_dos_casos_dificeis() {
    let v = novos();
    for caso in v["canonical"].as_array().unwrap() {
        assert_eq!(
            canonical_json(&caso["value"]),
            caso["canonical"].as_str().unwrap()
        );
        assert_eq!(
            hash_payload(&objeto(&caso["value"])).as_str(),
            caso["hash"].as_str().unwrap(),
            "{}",
            caso["value"]
        );
    }
}

#[test]
fn extracao_com_as_bordas() {
    let v = novos();
    let registros = serde_json::to_value(extract_data_records(&v["extract"]["source"])).unwrap();
    assert_eq!(registros, v["extract"]["records"]);
    let memorias = serde_json::to_value(extract_memory_records(&v["memories"]["input"])).unwrap();
    assert_eq!(memorias, v["memories"]["records"]);
}

#[test]
fn tipos_de_dado_e_de_memoria_na_ordem_do_typescript() {
    use sagyou_sync::{DATA_KINDS, MEMORY_KINDS, SyncKind, is_data_kind};
    let dados: Vec<SyncKind> = SyncKind::ALL
        .into_iter()
        .filter(|k| is_data_kind(*k))
        .collect();
    assert_eq!(dados, DATA_KINDS.to_vec());
    let memoria: Vec<SyncKind> = SyncKind::ALL
        .into_iter()
        .filter(|k| !is_data_kind(*k))
        .collect();
    assert_eq!(memoria, MEMORY_KINDS.to_vec());
    for k in SyncKind::ALL {
        assert_eq!(SyncKind::parse(k.as_str()), Some(k));
    }
    assert_eq!(SyncKind::parse("tipo_novo"), None);
}
