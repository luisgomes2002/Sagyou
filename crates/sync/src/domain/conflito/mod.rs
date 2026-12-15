//! O que fazer com uma versão recebida de outro aparelho (serviço de domínio do
//! conflito). Uma edição recebida está em conflito quando quem a mandou não viu a
//! versão atual deste aparelho (`baseHlc` diferente do `hlc` local). Sem conflito, o
//! HLC mais novo vence. Com conflito, o mais novo também vence em todo aparelho, e a
//! versão perdedora fica guardada 30 dias para nada sumir em silêncio. A dívida é a
//! exceção: saldo e pagamentos ligados tornam a escolha silenciosa perigosa, então a
//! versão local fica e o usuário escolhe. Porta de `merge.ts`.
use std::cmp::Ordering;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::domain::lote::WireRecord;
use crate::domain::registros::{SyncKind, hash_payload};
use crate::domain::versoes::{Hlc, KindId};

/// A versão que este aparelho tem do registro.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LocalVersion {
    pub hlc: String,
    pub hash: String,
    pub deleted: bool,
}

/// Onde o pai do registro está neste aparelho (`None` quando o tipo não tem pai).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct ParentState {
    pub present: bool,
    pub deleted: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Loser {
    Local,
    Incoming,
}

/// Serializa como o `Decision` do TypeScript (`{ type, loser? }`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(tag = "type", rename_all = "kebab-case")]
pub enum Decision {
    Apply,
    Skip,
    ApplyAndKeepLoser { loser: Loser },
    KeepLocalAndKeepLoser { loser: Loser },
    PendingChoice,
    WaitParent,
    OrphanConflict,
}

fn referencia(kind: SyncKind, id: Option<&Value>) -> Option<KindId> {
    match id {
        Some(Value::String(s)) if !s.is_empty() => Some(KindId {
            kind,
            id: s.clone(),
        }),
        _ => None,
    }
}

/// `PARENT_OF`: o registro sem o qual um filho não existe, lido do payload. Links
/// opcionais (o projeto de uma meta, a tarefa de um bloco) não são pai: apagar o alvo
/// só desliga. Um `match` exaustivo: um tipo novo não compila sem ser classificado.
fn pai_no_payload(kind: SyncKind, p: &Map<String, Value>) -> Option<KindId> {
    match kind {
        SyncKind::ProjectColumn
        | SyncKind::ProjectLink
        | SyncKind::Task
        | SyncKind::Sprint
        | SyncKind::Note
        | SyncKind::File => referencia(SyncKind::Project, p.get("projectId")),
        SyncKind::GoalEntry => referencia(SyncKind::Goal, p.get("goalId")),
        SyncKind::HabitCompletion => referencia(SyncKind::Habit, p.get("habitId")),
        SyncKind::FinancialDebt
        | SyncKind::Transaction
        | SyncKind::ShoppingItem
        | SyncKind::FinancialGoal
        | SyncKind::YieldSource
        | SyncKind::YieldEntry => referencia(SyncKind::FinancialTable, p.get("tableId")),
        SyncKind::Project
        | SyncKind::Goal
        | SyncKind::Habit
        | SyncKind::FinancialProfile
        | SyncKind::FinancialTable
        | SyncKind::TimeBlock
        | SyncKind::Routine
        | SyncKind::Memory => None,
    }
}

/// `parentOf`.
pub fn parent_of(record: &WireRecord) -> Option<KindId> {
    if record.deleted {
        return None;
    }
    let payload = record.payload.as_ref()?;
    pai_no_payload(SyncKind::parse(&record.kind)?, payload)
}

/// `decideIncoming`, na mesma ordem de condições do TypeScript.
pub fn decide_incoming(
    incoming: &WireRecord,
    local: Option<&LocalVersion>,
    parent: Option<ParentState>,
) -> Decision {
    if local.is_some_and(|l| l.hlc == incoming.hlc) {
        return Decision::Skip;
    }

    if !incoming.deleted
        && let Some(pai) = parent
    {
        if pai.deleted {
            return Decision::OrphanConflict;
        }
        if !pai.present {
            return Decision::WaitParent;
        }
    }

    let Some(local) = local else {
        return Decision::Apply;
    };

    let hash_recebido = incoming
        .payload
        .as_ref()
        .map(|p| hash_payload(p).as_str().to_string())
        .unwrap_or_default();
    if incoming.deleted == local.deleted && (incoming.deleted || hash_recebido == local.hash) {
        return Decision::Skip;
    }

    let mais_novo = Hlc::compare(&incoming.hlc, &local.hlc) == Ordering::Greater;
    if incoming.base_hlc.as_deref() == Some(local.hlc.as_str()) {
        return if mais_novo {
            Decision::Apply
        } else {
            Decision::Skip
        };
    }

    if incoming.kind == SyncKind::FinancialDebt.as_str() {
        return Decision::PendingChoice;
    }
    if mais_novo {
        Decision::ApplyAndKeepLoser {
            loser: Loser::Local,
        }
    } else {
        Decision::KeepLocalAndKeepLoser {
            loser: Loser::Incoming,
        }
    }
}
