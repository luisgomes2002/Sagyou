//! Quais registros ganham versão nova a cada captura, e as linhas que a gravam.
use std::cmp::Ordering;
use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};

use super::hlc::{Hlc, next_hlc};
use crate::domain::registros::{MEMORY_KINDS, SyncKind, SyncRecord};

/// A versão guardada de um registro (o hash fica no tombstone).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct StoredVersion {
    pub kind: SyncKind,
    pub id: String,
    pub hash: String,
    pub deleted: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct KindId {
    pub kind: SyncKind,
    pub id: String,
}

/// Que tipos uma captura cobre e se viu todos: uma captura completa (salvamento
/// inteiro) apaga toda versão viva que não viu; uma parcial (uma memória salva) só as
/// que ela nomeia.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncScope {
    pub kinds: Vec<SyncKind>,
    pub complete: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub removed_ids: Option<Vec<KindId>>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SyncPlan {
    pub upserts: Vec<SyncRecord>,
    pub deletes: Vec<StoredVersion>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncRow {
    pub kind: SyncKind,
    pub id: String,
    pub hlc: String,
    pub device_id: String,
    pub hash: String,
    pub deleted: bool,
    pub seq: u64,
}

/// A versão que um registro tem antes de uma captura nova a sobrescrever.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviousVersion {
    pub hlc: String,
    pub base_hlc: Option<String>,
    pub device_id: String,
    pub seq: u64,
}

/// O maior HLC e a maior sequência local já gravados.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncState {
    pub max_hlc: Option<String>,
    pub max_seq: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RebasedRow {
    #[serde(flatten)]
    pub row: SyncRow,
    pub base_hlc: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MemoryOp {
    Upsert,
    Archive,
    Delete,
    Replace,
    Scrub,
}

fn chave(kind: SyncKind, id: &str) -> (SyncKind, String) {
    (kind, id.to_string())
}

/// `planSyncChanges`.
pub fn plan_sync_changes(
    records: &[SyncRecord],
    stored: &[StoredVersion],
    scope: &SyncScope,
) -> SyncPlan {
    let tipos: HashSet<SyncKind> = scope.kinds.iter().copied().collect();
    // Um Map do JavaScript: a ordem é a da primeira inserção, o valor é o último.
    let mut ordem: Vec<(SyncKind, String)> = Vec::new();
    let mut versoes: HashMap<(SyncKind, String), &StoredVersion> = HashMap::new();
    for v in stored.iter().filter(|v| tipos.contains(&v.kind)) {
        let k = chave(v.kind, &v.id);
        if versoes.insert(k.clone(), v).is_none() {
            ordem.push(k);
        }
    }

    let mut vistos: HashSet<(SyncKind, String)> = HashSet::new();
    let mut upserts = Vec::new();
    for r in records.iter().filter(|r| tipos.contains(&r.kind)) {
        let k = chave(r.kind, &r.id);
        if !vistos.insert(k.clone()) {
            continue;
        }
        let muda = match versoes.get(&k) {
            None => true,
            Some(v) => v.deleted || v.hash != r.hash.as_str(),
        };
        if muda {
            upserts.push(r.clone());
        }
    }

    let mut deletes = Vec::new();
    if scope.complete {
        for k in &ordem {
            if let Some(v) = versoes.get(k)
                && !v.deleted
                && !vistos.contains(k)
            {
                deletes.push((*v).clone());
            }
        }
    } else {
        for removido in scope.removed_ids.iter().flatten() {
            if let Some(v) = versoes.get(&chave(removido.kind, &removido.id))
                && !v.deleted
            {
                deletes.push((*v).clone());
            }
        }
    }
    SyncPlan { upserts, deletes }
}

/// `captureBaseHlc`: a versão sobre a qual uma edição local nova é feita. Os outros
/// aparelhos só veem o que foi enviado, então uma edição sobre uma versão deste
/// aparelho ainda não enviada mantém a base dela.
pub fn capture_base_hlc(
    previous: Option<&PreviousVersion>,
    device_id: &str,
    pushed_seq: u64,
) -> Option<String> {
    let p = previous?;
    if p.device_id == device_id && p.seq > pushed_seq {
        return p.base_hlc.clone();
    }
    Some(p.hlc.clone())
}

/// `buildSyncRows`: cada linha com uma versão mais nova e a próxima sequência local.
pub fn build_sync_rows(
    plan: &SyncPlan,
    state: &SyncState,
    device_id: &str,
    now_ms: u64,
) -> Vec<SyncRow> {
    let mut hlc = state.max_hlc.clone();
    let mut seq = state.max_seq;
    let mut linha = |kind: SyncKind, id: &str, hash: &str, deleted: bool| {
        let proximo = next_hlc(now_ms, hlc.as_deref(), device_id);
        hlc = Some(proximo.clone());
        seq += 1;
        SyncRow {
            kind,
            id: id.to_string(),
            hlc: proximo,
            device_id: device_id.to_string(),
            hash: hash.to_string(),
            deleted,
            seq,
        }
    };
    let mut saida: Vec<SyncRow> = plan
        .upserts
        .iter()
        .map(|r| linha(r.kind, &r.id, r.hash.as_str(), false))
        .collect();
    saida.extend(
        plan.deletes
            .iter()
            .map(|v| linha(v.kind, &v.id, &v.hash, true)),
    );
    saida
}

/// `buildRebasedRow`: uma versão nova deste aparelho para conteúdo que ele já tem,
/// feita sobre `base_hlc` (uma versão recebida e guardada à parte). O HLC também passa
/// da base, porque a versão recebida nunca foi gravada e o máximo guardado pode estar
/// atrás dela.
pub fn build_rebased_row(
    current: &StoredVersion,
    base_hlc: &str,
    state: &SyncState,
    device_id: &str,
    now_ms: u64,
) -> RebasedRow {
    let ultimo = match &state.max_hlc {
        Some(max) if Hlc::compare(max, base_hlc) == Ordering::Greater => max.as_str(),
        _ => base_hlc,
    };
    RebasedRow {
        row: SyncRow {
            kind: current.kind,
            id: current.id.clone(),
            hlc: next_hlc(now_ms, Some(ultimo), device_id),
            device_id: device_id.to_string(),
            hash: current.hash.clone(),
            deleted: current.deleted,
            seq: state.max_seq + 1,
        },
        base_hlc: base_hlc.to_string(),
    }
}

/// `memoryCaptureScope`: escritas de memória vão direto ao SQL, poucas linhas por vez,
/// então a captura é parcial; só a substituição inteira (restaurar backup) vê todas.
pub fn memory_capture_scope(op: MemoryOp, ids: &[String]) -> SyncScope {
    match op {
        MemoryOp::Replace => SyncScope {
            kinds: MEMORY_KINDS.to_vec(),
            complete: true,
            removed_ids: None,
        },
        MemoryOp::Delete => SyncScope {
            kinds: MEMORY_KINDS.to_vec(),
            complete: false,
            removed_ids: Some(
                ids.iter()
                    .map(|id| KindId {
                        kind: SyncKind::Memory,
                        id: id.clone(),
                    })
                    .collect(),
            ),
        },
        MemoryOp::Upsert | MemoryOp::Archive | MemoryOp::Scrub => SyncScope {
            kinds: MEMORY_KINDS.to_vec(),
            complete: false,
            removed_ids: None,
        },
    }
}
