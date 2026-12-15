//! Versões: o relógio híbrido (`hlc`) e o plano que decide quais registros ganham
//! versão nova a cada salvamento (`plano`). Porta de `hlc.ts` e `plan.ts`.
mod hlc;
mod plano;

pub use hlc::{Hlc, next_hlc, parse_hlc};
pub use plano::{
    KindId, MemoryOp, PreviousVersion, RebasedRow, StoredVersion, SyncPlan, SyncRow, SyncScope,
    SyncState, build_rebased_row, build_sync_rows, capture_base_hlc, memory_capture_scope,
    plan_sync_changes,
};
