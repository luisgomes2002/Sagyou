//! Objetos de valor do sync: o tipo de registro, a chave e o hash do conteúdo.
use std::fmt;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

/// As unidades que o sync versiona. Cada uma é pequena de propósito: uma transação,
/// um dia de hábito ou uma coluna é um registro próprio, para edições em aparelhos
/// diferentes raramente disputarem o mesmo.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SyncKind {
    Project,
    ProjectColumn,
    ProjectLink,
    Task,
    Sprint,
    Note,
    Goal,
    GoalEntry,
    Habit,
    HabitCompletion,
    FinancialProfile,
    FinancialTable,
    FinancialDebt,
    Transaction,
    ShoppingItem,
    FinancialGoal,
    YieldSource,
    YieldEntry,
    File,
    TimeBlock,
    Routine,
    Memory,
}

impl SyncKind {
    /// Todos, na ordem do `SyncKind` do TypeScript.
    pub const ALL: [SyncKind; 22] = [
        SyncKind::Project,
        SyncKind::ProjectColumn,
        SyncKind::ProjectLink,
        SyncKind::Task,
        SyncKind::Sprint,
        SyncKind::Note,
        SyncKind::Goal,
        SyncKind::GoalEntry,
        SyncKind::Habit,
        SyncKind::HabitCompletion,
        SyncKind::FinancialProfile,
        SyncKind::FinancialTable,
        SyncKind::FinancialDebt,
        SyncKind::Transaction,
        SyncKind::ShoppingItem,
        SyncKind::FinancialGoal,
        SyncKind::YieldSource,
        SyncKind::YieldEntry,
        SyncKind::File,
        SyncKind::TimeBlock,
        SyncKind::Routine,
        SyncKind::Memory,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            SyncKind::Project => "project",
            SyncKind::ProjectColumn => "project_column",
            SyncKind::ProjectLink => "project_link",
            SyncKind::Task => "task",
            SyncKind::Sprint => "sprint",
            SyncKind::Note => "note",
            SyncKind::Goal => "goal",
            SyncKind::GoalEntry => "goal_entry",
            SyncKind::Habit => "habit",
            SyncKind::HabitCompletion => "habit_completion",
            SyncKind::FinancialProfile => "financial_profile",
            SyncKind::FinancialTable => "financial_table",
            SyncKind::FinancialDebt => "financial_debt",
            SyncKind::Transaction => "transaction",
            SyncKind::ShoppingItem => "shopping_item",
            SyncKind::FinancialGoal => "financial_goal",
            SyncKind::YieldSource => "yield_source",
            SyncKind::YieldEntry => "yield_entry",
            SyncKind::File => "file",
            SyncKind::TimeBlock => "time_block",
            SyncKind::Routine => "routine",
            SyncKind::Memory => "memory",
        }
    }

    /// O tipo pelo nome do fio; `None` para um tipo que este código não conhece (um
    /// aparelho mais novo pode mandar um).
    pub fn parse(nome: &str) -> Option<SyncKind> {
        SyncKind::ALL.into_iter().find(|k| k.as_str() == nome)
    }
}

impl fmt::Display for SyncKind {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

/// Dado do app (`true`) ou memória (`false`). Um `match` exaustivo: um tipo novo não
/// compila sem ser classificado.
pub fn is_data_kind(kind: SyncKind) -> bool {
    match kind {
        SyncKind::Project
        | SyncKind::ProjectColumn
        | SyncKind::ProjectLink
        | SyncKind::Task
        | SyncKind::Sprint
        | SyncKind::Note
        | SyncKind::Goal
        | SyncKind::GoalEntry
        | SyncKind::Habit
        | SyncKind::HabitCompletion
        | SyncKind::FinancialProfile
        | SyncKind::FinancialTable
        | SyncKind::FinancialDebt
        | SyncKind::Transaction
        | SyncKind::ShoppingItem
        | SyncKind::FinancialGoal
        | SyncKind::YieldSource
        | SyncKind::YieldEntry
        | SyncKind::File
        | SyncKind::TimeBlock
        | SyncKind::Routine => true,
        SyncKind::Memory => false,
    }
}

/// `DATA_KINDS` do TypeScript (um teste confere contra `is_data_kind`).
pub const DATA_KINDS: [SyncKind; 21] = [
    SyncKind::Project,
    SyncKind::ProjectColumn,
    SyncKind::ProjectLink,
    SyncKind::Task,
    SyncKind::Sprint,
    SyncKind::Note,
    SyncKind::Goal,
    SyncKind::GoalEntry,
    SyncKind::Habit,
    SyncKind::HabitCompletion,
    SyncKind::FinancialProfile,
    SyncKind::FinancialTable,
    SyncKind::FinancialDebt,
    SyncKind::Transaction,
    SyncKind::ShoppingItem,
    SyncKind::FinancialGoal,
    SyncKind::YieldSource,
    SyncKind::YieldEntry,
    SyncKind::File,
    SyncKind::TimeBlock,
    SyncKind::Routine,
];

pub const MEMORY_KINDS: [SyncKind; 1] = [SyncKind::Memory];

/// `recordKey` do TypeScript: `<kind>:<id>`.
#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct RecordKey {
    pub kind: String,
    pub id: String,
}

impl RecordKey {
    pub fn new(kind: &str, id: &str) -> RecordKey {
        RecordKey {
            kind: kind.to_string(),
            id: id.to_string(),
        }
    }
}

impl fmt::Display for RecordKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}:{}", self.kind, self.id)
    }
}

/// SHA-256 em hex do JSON canônico de um payload. Só nasce pelo `hash_payload` ou de
/// um texto de 64 hex minúsculos.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct ContentHash(String);

impl ContentHash {
    pub(crate) fn from_hex_unchecked(hex: String) -> ContentHash {
        ContentHash(hex)
    }

    /// Um hash vindo de fora (o banco, um lote): só 64 hex minúsculos.
    pub fn parse(texto: &str) -> Option<ContentHash> {
        let valido = texto.len() == 64
            && texto
                .bytes()
                .all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'));
        valido.then(|| ContentHash(texto.to_string()))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

/// Um registro como o sync o vê: tipo, id, o payload como o SQLite grava e o hash.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SyncRecord {
    pub kind: SyncKind,
    pub id: String,
    pub payload: Map<String, Value>,
    pub hash: ContentHash,
}
