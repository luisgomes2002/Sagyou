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

pub use domain::conflito::{
    Decision, LocalVersion, Loser, ParentState, decide_incoming, parent_of,
};
pub use domain::lote::{
    MAX_BATCH_BYTES, MAX_BATCH_RECORDS, OutgoingRow, WireRecord, build_outgoing, decode_batch,
    encode_batch, pack_batches, record_key,
};
pub use domain::registros::{
    ContentHash, DATA_KINDS, MEMORY_KINDS, RecordKey, SyncKind, SyncRecord, canonical_json,
    extract_data_records, extract_memory_records, hash_payload, is_data_kind,
};
pub use domain::versoes::{
    Hlc, KindId, MemoryOp, PreviousVersion, RebasedRow, StoredVersion, SyncPlan, SyncRow,
    SyncScope, SyncState, build_rebased_row, build_sync_rows, capture_base_hlc,
    memory_capture_scope, next_hlc, parse_hlc, plan_sync_changes,
};
pub use error::SyncError;
