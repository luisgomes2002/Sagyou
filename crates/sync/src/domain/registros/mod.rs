//! Registros sincronizáveis: os tipos (`tipos`), o JSON canônico e o hash que decide
//! se um registro mudou (`canonico`) e a extração do estado do app em registros
//! (`extracao`). Porta de `packages/core/src/sync/records.ts`.
mod canonico;
mod extracao;
mod tipos;

pub use canonico::{canonical_json, hash_payload};
pub use extracao::{extract_data_records, extract_memory_records};
pub use tipos::{
    ContentHash, DATA_KINDS, MEMORY_KINDS, RecordKey, SyncKind, SyncRecord, is_data_kind,
};
