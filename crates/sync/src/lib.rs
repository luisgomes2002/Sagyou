//! Sincronização entre aparelhos: as regras puras do `@sagyou/core/sync`, portadas
//! com resultado idêntico ao TypeScript (provado pelos vetores em `tests/`).
//!
//! Código **dormente**: nada no app o chama até o sistema inteiro estar 1 para 1.
//! Pode usar: `core`. Não pode: `store`, `agent`, `remote`, `bindings`, `app`.
//!
//! Organização: `domain/` (regras puras, um módulo por subassunto), `app/` (casos de
//! uso que chamam portas), `ports/` (efeitos como traits) e `adapters/` (o sistema).
mod domain;
mod error;

pub use domain::registros::{
    ContentHash, DATA_KINDS, MEMORY_KINDS, RecordKey, SyncKind, SyncRecord, canonical_json,
    extract_data_records, extract_memory_records, hash_payload, is_data_kind,
};
pub use error::SyncError;
