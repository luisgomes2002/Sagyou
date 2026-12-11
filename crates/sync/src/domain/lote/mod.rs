//! O que vai pelo fio: as versões que este aparelho criou desde o último envio, cada
//! uma com o payload atual do registro, em lotes pequenos o bastante para um pedido.
//! Um lote é `{v: 1, records}` em JSON, comprimido (gzip) antes de ser selado; o
//! servidor só vê os bytes selados. Porta de `batch.ts`.
use std::collections::HashMap;
use std::io::{Read as _, Write as _};

use flate2::Compression;
use flate2::read::MultiGzDecoder;
use flate2::write::GzEncoder;
use sagyou_core::js_string_of;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::domain::registros::{RecordKey, SyncKind, SyncRecord, canonical_json};
use crate::error::SyncError;

pub const MAX_BATCH_BYTES: usize = 262_144;
pub const MAX_BATCH_RECORDS: usize = 500;
const BATCH_VERSION: f64 = 1.0;
/// Um lote legítimo tem no máximo ~256 KB (`MAX_BATCH_BYTES`); o Worker aceita ~1,5 MB
/// comprimidos. Acima disto o lote é recusado em vez de ocupar a memória (o TypeScript
/// não tem limite próprio, só o do V8; em Rust a falta de memória derruba o processo).
const MAX_DECODED_BATCH_BYTES: u64 = 8 * 1024 * 1024;
const MAX_ERROR_VALUE_CHARS: usize = 32;

/// Uma versão como os dois aparelhos a entendem; quem recebe recalcula o hash. O
/// `kind` é texto, como no `isWireRecord` do TypeScript: um aparelho mais novo pode
/// mandar um tipo que este código ainda não conhece.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WireRecord {
    pub kind: String,
    pub id: String,
    pub hlc: String,
    /// A versão sobre a qual esta edição foi feita; `None` para a primeira.
    pub base_hlc: Option<String>,
    pub deleted: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub payload: Option<Map<String, Value>>,
}

/// Uma linha de `sync_records` esperando envio.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OutgoingRow {
    pub kind: SyncKind,
    pub id: String,
    pub hlc: String,
    pub base_hlc: Option<String>,
    pub deleted: bool,
    pub seq: u64,
}

/// `recordKey`: `<kind>:<id>`.
pub fn record_key(kind: &str, id: &str) -> String {
    RecordKey::new(kind, id).to_string()
}

/// `buildOutgoing`: cada versão pendente com o payload atual do registro. Uma versão
/// cujo registro não existe mais vai como tombstone (um delete já está a caminho).
pub fn build_outgoing(
    rows: &[OutgoingRow],
    current: &HashMap<String, SyncRecord>,
) -> Vec<WireRecord> {
    let mut ordenadas: Vec<&OutgoingRow> = rows.iter().collect();
    ordenadas.sort_by_key(|r| r.seq);
    ordenadas
        .into_iter()
        .map(|row| {
            let registro = if row.deleted {
                None
            } else {
                current.get(&record_key(row.kind.as_str(), &row.id))
            };
            WireRecord {
                kind: row.kind.as_str().to_string(),
                id: row.id.clone(),
                hlc: row.hlc.clone(),
                base_hlc: row.base_hlc.clone(),
                deleted: registro.is_none(),
                payload: registro.map(|r| r.payload.clone()),
            }
        })
        .collect()
}

/// Bytes UTF-8 do `JSON.stringify` do registro (a ordem das chaves não muda o tamanho,
/// e o `canonical_json` escreve como o JavaScript).
fn bytes_no_fio(r: &WireRecord) -> usize {
    serde_json::to_value(r).map_or(0, |v| canonical_json(&v).len())
}

/// `packBatches`: lotes de até `MAX_BATCH_RECORDS` registros e `MAX_BATCH_BYTES`
/// bytes; um registro maior que o limite viaja sozinho.
pub fn pack_batches(records: Vec<WireRecord>) -> Vec<(Vec<WireRecord>, usize)> {
    let mut lotes = Vec::new();
    let mut atual: Vec<WireRecord> = Vec::new();
    let mut bytes = 0;
    for r in records {
        let tamanho = bytes_no_fio(&r) + 1;
        if !atual.is_empty()
            && (atual.len() >= MAX_BATCH_RECORDS || bytes + tamanho > MAX_BATCH_BYTES)
        {
            lotes.push((std::mem::take(&mut atual), bytes));
            bytes = 0;
        }
        atual.push(r);
        bytes += tamanho;
    }
    if !atual.is_empty() {
        lotes.push((atual, bytes));
    }
    lotes
}

/// `encodeBatch`: `{v: 1, records}` em JSON, com gzip.
pub fn encode_batch(records: &[WireRecord]) -> Result<Vec<u8>, SyncError> {
    let corpo = serde_json::json!({ "v": 1, "records": records });
    let mut gz = GzEncoder::new(Vec::new(), Compression::default());
    gz.write_all(corpo.to_string().as_bytes())
        .map_err(|_| SyncError::EncodeBatch)?;
    gz.finish().map_err(|_| SyncError::EncodeBatch)
}

/// `isWireRecord`, regra por regra (o serde derivado aceitaria `baseHlc` ausente e
/// `payload: null`, que o TypeScript recusa). Consome o valor: o payload é movido, não copiado.
fn registro_do_fio(v: Value) -> Option<WireRecord> {
    let Value::Object(mut r) = v else {
        return None;
    };
    let kind = r.get("kind")?.as_str()?.to_string();
    let id = r.get("id")?.as_str()?.to_string();
    let hlc = r.get("hlc")?.as_str()?.to_string();
    let base_hlc = match r.get("baseHlc")? {
        Value::Null => None,
        Value::String(s) => Some(s.clone()),
        _ => return None,
    };
    let deleted = r.get("deleted")?.as_bool()?;
    let payload = if deleted {
        if r.contains_key("payload") {
            return None;
        }
        None
    } else {
        match r.remove("payload")? {
            Value::Object(p) => Some(p),
            _ => return None,
        }
    };
    Some(WireRecord {
        kind,
        id,
        hlc,
        base_hlc,
        deleted,
        payload,
    })
}

/// `decodeBatch`. Lê no máximo `MAX_DECODED_BATCH_BYTES` descomprimidos, aceita mais de
/// um membro gzip e recusa lixo depois do primeiro (como o fflate), e lê UTF-8 inválido
/// com U+FFFD (como o `strFromU8` do fflate).
pub fn decode_batch(bytes: &[u8]) -> Result<Vec<WireRecord>, SyncError> {
    let mut bruto = Vec::new();
    MultiGzDecoder::new(bytes)
        .take(MAX_DECODED_BATCH_BYTES + 1)
        .read_to_end(&mut bruto)
        .map_err(|_| SyncError::InvalidBatch)?;
    if bruto.len() as u64 > MAX_DECODED_BATCH_BYTES {
        return Err(SyncError::InvalidBatch);
    }
    let texto = String::from_utf8_lossy(&bruto);
    let lido: Value = serde_json::from_str(&texto).map_err(|_| SyncError::InvalidBatch)?;
    let (versao, registros) = match lido {
        Value::Object(mut m) => (m.remove("v"), m.remove("records")),
        // `typeof [] === 'object'`: passa da primeira checagem e cai na da versão.
        Value::Array(_) => (None, None),
        _ => return Err(SyncError::InvalidBatch),
    };
    if versao.as_ref().and_then(Value::as_f64) != Some(BATCH_VERSION) {
        let visto: String = js_string_of(versao.as_ref())
            .chars()
            .take(MAX_ERROR_VALUE_CHARS)
            .collect();
        return Err(SyncError::UnsupportedBatchVersion(visto));
    }
    match registros {
        Some(Value::Array(itens)) => itens
            .into_iter()
            .map(|r| registro_do_fio(r).ok_or(SyncError::InvalidBatch))
            .collect(),
        _ => Err(SyncError::InvalidBatch),
    }
}
