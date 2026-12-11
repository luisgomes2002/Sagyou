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
    let completa = serde_json::to_value(extract_data_records(&v["extractFull"]["source"])).unwrap();
    assert_eq!(completa, v["extractFull"]["records"]);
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

// ── Versões: HLC e plano ─────────────────────────────────────────────────────

use sagyou_sync::{
    MemoryOp, OutgoingRow, PreviousVersion, StoredVersion, SyncError, SyncPlan, SyncRecord,
    SyncScope, SyncState, WireRecord, build_outgoing, build_rebased_row, build_sync_rows,
    capture_base_hlc, decode_batch, encode_batch, memory_capture_scope, next_hlc, pack_batches,
    parse_hlc, plan_sync_changes,
};

fn de<T: serde::de::DeserializeOwned>(v: &Value) -> T {
    serde_json::from_value(v.clone()).unwrap_or_else(|e| panic!("{e}: {v}"))
}

#[test]
fn hlc_le_e_avanca_como_no_typescript() {
    let v = novos();
    for caso in v["hlc"]["parse"].as_array().unwrap() {
        let lido = serde_json::to_value(parse_hlc(caso["hlc"].as_str().unwrap())).unwrap();
        assert_eq!(lido, caso["parsed"], "{}", caso["hlc"]);
    }
    for caso in v["hlc"]["next"].as_array().unwrap() {
        let proximo = next_hlc(
            caso["nowMs"].as_u64().unwrap(),
            caso["last"].as_str(),
            caso["deviceId"].as_str().unwrap(),
        );
        assert_eq!(proximo, caso["next"].as_str().unwrap(), "{caso}");
    }
}

#[test]
fn plano_de_versoes_como_no_typescript() {
    let v = novos();
    let p = &v["plan"];
    for caso in p["planSyncChanges"].as_array().unwrap() {
        let registros: Vec<SyncRecord> = de(&caso["records"]);
        let guardadas: Vec<StoredVersion> = de(&caso["stored"]);
        let escopo: SyncScope = de(&caso["scope"]);
        let plano = plan_sync_changes(&registros, &guardadas, &escopo);
        assert_eq!(serde_json::to_value(plano).unwrap(), caso["plan"], "{caso}");
    }
    for caso in p["buildSyncRows"].as_array().unwrap() {
        let plano: SyncPlan = de(&caso["plan"]);
        let estado: SyncState = de(&caso["state"]);
        let linhas = build_sync_rows(
            &plano,
            &estado,
            caso["deviceId"].as_str().unwrap(),
            caso["nowMs"].as_u64().unwrap(),
        );
        assert_eq!(
            serde_json::to_value(linhas).unwrap(),
            caso["rows"],
            "{caso}"
        );
    }
    for caso in p["captureBaseHlc"].as_array().unwrap() {
        let anterior: Option<PreviousVersion> = caso.get("previous").map(de::<PreviousVersion>);
        let base = capture_base_hlc(
            anterior.as_ref(),
            caso["deviceId"].as_str().unwrap(),
            caso["pushedSeq"].as_u64().unwrap(),
        );
        assert_eq!(serde_json::to_value(base).unwrap(), caso["base"], "{caso}");
    }
    for caso in p["buildRebasedRow"].as_array().unwrap() {
        let atual: StoredVersion = de(&caso["current"]);
        let estado: SyncState = de(&caso["state"]);
        let linha = build_rebased_row(
            &atual,
            caso["baseHlc"].as_str().unwrap(),
            &estado,
            caso["deviceId"].as_str().unwrap(),
            caso["nowMs"].as_u64().unwrap(),
        );
        assert_eq!(serde_json::to_value(linha).unwrap(), caso["row"], "{caso}");
    }
    for caso in p["memoryCaptureScope"].as_array().unwrap() {
        let op: MemoryOp = de(&caso["op"]);
        let ids: Vec<String> = de(&caso["ids"]);
        let escopo = memory_capture_scope(op, &ids);
        assert_eq!(
            serde_json::to_value(escopo).unwrap(),
            caso["scope"],
            "{caso}"
        );
    }
}

// ── Lote ─────────────────────────────────────────────────────────────────────

/// A mesma expansão de receita que o gerador TypeScript faz (`expandRecipe`).
fn expandir(receita: &Value) -> Vec<WireRecord> {
    let n = receita["n"].as_u64().unwrap();
    let texto = receita["text"]
        .as_str()
        .unwrap()
        .repeat(receita["repeat"].as_u64().unwrap() as usize);
    (0..n)
        .map(|i| {
            let mut payload = Map::new();
            payload.insert("id".into(), Value::String(format!("t{i}")));
            payload.insert("title".into(), Value::String(texto.clone()));
            WireRecord {
                kind: "task".into(),
                id: format!("t{i}"),
                hlc: format!("{i:015}-0000-d"),
                base_hlc: None,
                deleted: false,
                payload: Some(payload),
            }
        })
        .collect()
}

fn gzip(texto: &str) -> Vec<u8> {
    use std::io::Write as _;
    let mut e = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
    e.write_all(texto.as_bytes()).unwrap();
    e.finish().unwrap()
}

#[test]
fn lote_como_no_typescript() {
    let v = novos();
    let b = &v["batch"];
    for caso in b["buildOutgoing"].as_array().unwrap() {
        let linhas: Vec<OutgoingRow> = de(&caso["rows"]);
        let atual: std::collections::HashMap<String, SyncRecord> = caso["current"]
            .as_array()
            .unwrap()
            .iter()
            .map(|par| (par[0].as_str().unwrap().to_string(), de(&par[1])))
            .collect();
        let fio = build_outgoing(&linhas, &atual);
        assert_eq!(serde_json::to_value(fio).unwrap(), caso["wire"]);
    }
    for caso in b["packBatches"].as_array().unwrap() {
        let tamanhos: Vec<Value> = pack_batches(expandir(&caso["recipe"]))
            .into_iter()
            .map(|(registros, bytes)| serde_json::json!([registros.len(), bytes]))
            .collect();
        assert_eq!(Value::Array(tamanhos), caso["sizes"], "{}", caso["recipe"]);
    }
    for caso in b["decode"].as_array().unwrap() {
        // Divergências conhecidas têm teste próprio (mais abaixo).
        if caso.get("divergence").is_some() {
            continue;
        }
        let resultado = decode_batch(&gzip(caso["json"].as_str().unwrap()));
        match (caso.get("ok"), resultado) {
            (Some(ok), Ok(registros)) => assert_eq!(&serde_json::to_value(registros).unwrap(), ok),
            (None, Err(SyncError::UnsupportedBatchVersion(_))) => {
                assert_eq!(caso["error"], "version", "{}", caso["json"])
            }
            (None, Err(SyncError::InvalidBatch)) => {
                assert_eq!(caso["error"], "invalid", "{}", caso["json"])
            }
            (esperado, obtido) => {
                panic!("{}: esperado {esperado:?}, obtido {obtido:?}", caso["json"])
            }
        }
    }
    assert_eq!(decode_batch(b"nao e gzip"), Err(SyncError::InvalidBatch));
}

#[test]
fn lote_do_rust_volta_igual() {
    let v = legado();
    let registros: Vec<WireRecord> = de(&v["batch"]["records"]);
    let ida_e_volta = decode_batch(&encode_batch(&registros).unwrap()).unwrap();
    assert_eq!(ida_e_volta, registros);
}

// ── Conflito: decisão de merge ───────────────────────────────────────────────

use sagyou_sync::{LocalVersion, ParentState, decide_incoming, parent_of};

#[test]
fn decisao_de_merge_em_toda_a_matriz() {
    let v = novos();
    let casos = v["merge"]["decide"].as_array().unwrap();
    assert!(casos.len() >= 100, "a matriz encolheu: {}", casos.len());
    for caso in casos {
        let recebido: WireRecord = de(&caso["incoming"]);
        let local: Option<LocalVersion> = de(&caso["local"]);
        let pai: Option<ParentState> = de(&caso["parent"]);
        let decisao = decide_incoming(&recebido, local.as_ref(), pai);
        assert_eq!(
            serde_json::to_value(decisao).unwrap(),
            caso["decision"],
            "{caso}"
        );
    }
}

#[test]
fn pai_de_cada_tipo() {
    let v = novos();
    for caso in v["merge"]["parentOf"].as_array().unwrap() {
        let registro: WireRecord = de(&caso["record"]);
        let pai = serde_json::to_value(parent_of(&registro)).unwrap();
        assert_eq!(pai, caso["parent"], "{caso}");
    }
}

// ── Cripto e códigos ─────────────────────────────────────────────────────────

use sagyou_sync::{
    RandomSource, RecoveryCodeError, ServerUrlError, derive_keys, encode_pair_code,
    from_recovery_code, key_proof, normalize_server_url, opaque_device_id, open_batch,
    parse_pair_code, seal_batch, to_recovery_code,
};

fn bytes_hex(texto: &str) -> Vec<u8> {
    (0..texto.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&texto[i..i + 2], 16).unwrap())
        .collect()
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn chave(texto: &str) -> [u8; 32] {
    bytes_hex(texto).try_into().unwrap()
}

#[test]
fn deriva_as_mesmas_chaves_ids_e_codigos_do_desktop_antigo() {
    let v = legado();
    let c = &v["crypto"];
    let key = chave(c["keyHex"].as_str().unwrap());
    let derivadas = derive_keys(&key);
    assert_eq!(hex(&derivadas.enc), c["encHex"].as_str().unwrap());
    assert_eq!(hex(&derivadas.id), c["idHex"].as_str().unwrap());
    assert_eq!(
        opaque_device_id(&derivadas.id, c["deviceId"].as_str().unwrap()),
        c["opaqueId"].as_str().unwrap()
    );
    assert_eq!(key_proof(&derivadas.id), c["keyProof"].as_str().unwrap());
    let url = c["url"].as_str().unwrap();
    assert_eq!(
        to_recovery_code(&key, url),
        c["recoveryCode"].as_str().unwrap()
    );
    let par = encode_pair_code(url, &key, c["invite"].as_str().unwrap());
    assert_eq!(par, c["pairCode"].as_str().unwrap());
    assert_eq!(parse_pair_code(&par).unwrap().sync_key, key);
}

#[test]
fn abre_o_lote_selado_pelo_desktop_antigo() {
    let v = legado();
    let enc = chave(v["crypto"]["encHex"].as_str().unwrap());
    let aberto = open_batch(
        &enc,
        v["crypto"]["opaqueId"].as_str().unwrap(),
        v["batch"]["batchId"].as_str().unwrap(),
        v["batch"]["sealed"].as_str().unwrap(),
    )
    .unwrap();
    let registros = serde_json::to_value(decode_batch(&aberto).unwrap()).unwrap();
    assert_eq!(registros, v["batch"]["records"]);
}

/// Bytes "aleatórios" fixos, para o teste ser determinístico.
struct Falso(u8);

impl RandomSource for Falso {
    fn fill(&mut self, out: &mut [u8]) -> Result<(), SyncError> {
        for b in out.iter_mut() {
            *b = self.0;
            self.0 = self.0.wrapping_add(1);
        }
        Ok(())
    }
}

struct Quebrado;

impl RandomSource for Quebrado {
    fn fill(&mut self, _out: &mut [u8]) -> Result<(), SyncError> {
        Err(SyncError::Random)
    }
}

#[test]
fn o_que_o_rust_sela_o_rust_abre_e_o_adulterado_e_recusado() {
    let v = legado();
    let enc = derive_keys(&chave(v["crypto"]["keyHex"].as_str().unwrap())).enc;
    let registros: Vec<WireRecord> = de(&v["batch"]["records"]);
    let selado = seal_batch(
        &enc,
        "dev",
        "b1",
        &encode_batch(&registros).unwrap(),
        &mut Falso(7),
    )
    .unwrap();
    let aberto = open_batch(&enc, "dev", "b1", &selado).unwrap();
    assert_eq!(decode_batch(&aberto).unwrap(), registros);
    assert_eq!(
        open_batch(&enc, "dev", "outro-lote", &selado),
        Err(SyncError::Decrypt)
    );
    assert_eq!(
        open_batch(&enc, "outro", "b1", &selado),
        Err(SyncError::Decrypt)
    );
    assert_eq!(
        open_batch(&enc, "dev", "b1", "não é base64!"),
        Err(SyncError::Decrypt)
    );
    assert_eq!(
        open_batch(&enc, "dev", "b1", "AAAA"),
        Err(SyncError::Decrypt)
    );
    assert_eq!(
        seal_batch(&enc, "dev", "b1", b"x", &mut Quebrado),
        Err(SyncError::Random)
    );
}

#[test]
fn codigos_e_url_como_no_typescript() {
    let v = novos();
    let c = &v["codes"];
    for caso in c["recovery"].as_array().unwrap() {
        let texto = caso["text"].as_str().unwrap();
        match (from_recovery_code(texto), caso.get("ok")) {
            (Ok((key, url)), Some(ok)) => {
                assert_eq!(hex(&key), ok["keyHex"].as_str().unwrap(), "{texto:?}");
                assert_eq!(url, ok["url"].as_str().unwrap(), "{texto:?}");
            }
            (Err(erro), None) => {
                let nome = match erro {
                    RecoveryCodeError::Length => "length",
                    RecoveryCodeError::Character => "character",
                    RecoveryCodeError::Checksum => "checksum",
                    RecoveryCodeError::Url => "url",
                };
                assert_eq!(nome, caso["error"].as_str().unwrap(), "{texto:?}");
            }
            (obtido, esperado) => panic!("{texto:?}: esperado {esperado:?}, obtido {obtido:?}"),
        }
    }
    for caso in c["pair"].as_array().unwrap() {
        let texto = caso["text"].as_str().unwrap();
        match (parse_pair_code(texto), caso.get("ok")) {
            (Ok(par), Some(ok)) => {
                assert_eq!(par.url, ok["url"].as_str().unwrap(), "{texto:?}");
                assert_eq!(
                    hex(&par.sync_key),
                    ok["keyHex"].as_str().unwrap(),
                    "{texto:?}"
                );
                assert_eq!(par.invite, ok["invite"].as_str().unwrap(), "{texto:?}");
            }
            (Err(_), None) => assert_eq!(caso["error"], "invalid"),
            (obtido, esperado) => panic!("{texto:?}: esperado {esperado:?}, obtido {obtido:?}"),
        }
    }
    for caso in c["serverUrl"].as_array().unwrap() {
        let entrada = caso["input"].as_str().unwrap();
        match (normalize_server_url(entrada), caso.get("ok")) {
            (Ok(url), Some(ok)) => assert_eq!(url, ok.as_str().unwrap(), "{entrada:?}"),
            (Err(ServerUrlError::Invalid), None) => {
                assert_eq!(caso["error"], "invalid", "{entrada:?}")
            }
            (Err(ServerUrlError::NotHttps), None) => {
                assert_eq!(caso["error"], "https", "{entrada:?}")
            }
            (obtido, esperado) => panic!("{entrada:?}: esperado {esperado:?}, obtido {obtido:?}"),
        }
    }
}

// ── Fronteiras do lote (revisão de segurança) ────────────────────────────────

fn gzip_bytes(bytes: &[u8]) -> Vec<u8> {
    use std::io::Write as _;
    let mut e = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
    e.write_all(bytes).unwrap();
    e.finish().unwrap()
}

#[test]
fn lote_que_expande_demais_e_recusado_sem_estourar_a_memoria() {
    // 40 MB de zeros comprimem para ~40 KB: uma bomba de descompressão em miniatura.
    let bomba = gzip_bytes(&vec![b' '; 40 * 1024 * 1024]);
    assert!(bomba.len() < 100 * 1024);
    assert_eq!(decode_batch(&bomba), Err(SyncError::InvalidBatch));
}

#[test]
fn lote_com_lixo_depois_do_gzip_e_recusado_como_no_typescript() {
    let mut lote = encode_batch(&[]).unwrap();
    assert_eq!(decode_batch(&lote), Ok(Vec::new()));
    lote.extend_from_slice(b"lixo depois do gzip");
    assert_eq!(decode_batch(&lote), Err(SyncError::InvalidBatch));
}

#[test]
fn lote_com_utf8_invalido_e_lido_como_o_typescript_le() {
    // O fflate troca bytes inválidos por U+FFFD; o JSON continua válido.
    let mut corpo = br#"{"v":1,"records":[{"kind":"task","id":"a","hlc":"h","baseHlc":null,"deleted":false,"payload":{"t":""#.to_vec();
    corpo.extend_from_slice(&[0xff, 0xfe]);
    corpo.extend_from_slice(br#""}}]}"#);
    let registros = decode_batch(&gzip_bytes(&corpo)).unwrap();
    assert_eq!(
        registros[0].payload.as_ref().unwrap()["t"],
        "\u{fffd}\u{fffd}"
    );
}

#[test]
fn a_versao_desconhecida_nao_leva_o_texto_inteiro_do_atacante() {
    let longo = "x".repeat(10_000);
    let corpo = format!(r#"{{"v":"{longo}","records":[]}}"#);
    match decode_batch(&gzip(&corpo)) {
        Err(SyncError::UnsupportedBatchVersion(v)) => assert!(v.chars().count() <= 32),
        outro => panic!("{outro:?}"),
    }
}

#[test]
fn cada_selo_usa_um_nonce_novo() {
    let enc = [7u8; 32];
    let mut os = sagyou_sync::OsRandom;
    let a = seal_batch(&enc, "dev", "b", b"igual", &mut os).unwrap();
    let b = seal_batch(&enc, "dev", "b", b"igual", &mut os).unwrap();
    assert_ne!(a, b);
}

// ── Divergências conhecidas do TypeScript (só quem tem a chave as produz) ─────
//
// O TypeScript aceita estas entradas e o Rust recusa o lote inteiro (`InvalidBatch`).
// É a direção segura, mas é uma divergência: antes de ligar o Rust ao app, decidir o
// comportamento nos dois lados (task "Rust sync: divergências conhecidas do lote").

#[test]
fn divergencia_conhecida_surrogate_solto_no_payload() {
    // `"\ud83d"` é um emoji cortado ao meio: JSON válido no JavaScript, impossível numa `String`.
    let corpo = r#"{"v":1,"records":[{"kind":"task","id":"a","hlc":"h","baseHlc":null,"deleted":false,"payload":{"t":"Deploy \ud83d"}}]}"#;
    assert_eq!(decode_batch(&gzip(corpo)), Err(SyncError::InvalidBatch));
}

#[test]
fn divergencia_conhecida_aninhamento_acima_de_128_niveis() {
    let fundo = format!("{}1{}", "[".repeat(200), "]".repeat(200));
    let corpo = format!(
        r#"{{"v":1,"records":[{{"kind":"task","id":"a","hlc":"h","baseHlc":null,"deleted":false,"payload":{{"t":{fundo}}}}}]}}"#
    );
    assert_eq!(decode_batch(&gzip(&corpo)), Err(SyncError::InvalidBatch));
}
