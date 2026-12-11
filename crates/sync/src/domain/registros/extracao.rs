//! `extractDataRecords` e `extractMemoryRecords` do TypeScript: o estado do app (no
//! JSON do `store:load`) vira registros. As listas de campos espelham o que o
//! `prepareWrite().insert` do `store.ts` grava, para o registro relido do banco ter o
//! mesmo hash do objeto do renderer. Um campo novo numa entidade persistida entra
//! aqui e no TypeScript, ou as edições nele nunca viram versão.
use sagyou_core::{
    js_cmp, js_number_to_string, js_string_of, js_string_to_number, js_trim, money_text,
    transaction_details,
};
use serde_json::{Map, Number, Value};

use super::canonico::hash_payload;
use super::tipos::{SyncKind, SyncRecord};

type Linha = Map<String, Value>;

/// Os campos de um registro; um campo `None` é o `undefined` do TypeScript (some).
struct Campos(Map<String, Value>);

impl Campos {
    fn new() -> Campos {
        Campos(Map::new())
    }

    fn com(mut self, chave: &str, valor: Option<Value>) -> Campos {
        if let Some(v) = valor {
            self.0.insert(chave.to_string(), v);
        }
        self
    }
}

fn campo(linha: &Linha, chave: &str) -> Option<Value> {
    linha.get(chave).cloned()
}

fn texto(s: &str) -> Option<Value> {
    Some(Value::String(s.to_string()))
}

/// Só os itens que são objeto (não lista, não nulo).
fn linhas(valor: Option<&Value>) -> Vec<&Linha> {
    match valor {
        Some(Value::Array(itens)) => itens.iter().filter_map(Value::as_object).collect(),
        _ => Vec::new(),
    }
}

/// `[...new Set(textos)].sort()`: só textos, sem repetição, ordem UTF-16.
fn conjunto_ordenado(valor: Option<&Value>) -> Vec<String> {
    let mut saida: Vec<String> = match valor {
        Some(Value::Array(itens)) => itens
            .iter()
            .filter_map(Value::as_str)
            .map(str::to_string)
            .collect(),
        _ => Vec::new(),
    };
    saida.sort_by(|a, b| js_cmp(a, b));
    saida.dedup();
    saida
}

fn lista_de_textos(v: Vec<String>) -> Option<Value> {
    Some(Value::Array(v.into_iter().map(Value::String).collect()))
}

fn estilo_de_borda(valor: Option<&Value>) -> Option<Value> {
    match valor.and_then(Value::as_str) {
        Some(s @ ("solid" | "dashed")) => texto(s),
        _ => None,
    }
}

/// O número como o JavaScript o escreveria em JSON: inteiro sem `.0`.
fn numero_js(n: f64) -> Value {
    let inteiro = n.fract() == 0.0 && n.abs() < 1e19;
    if inteiro {
        let txt = js_number_to_string(n);
        if let Ok(i) = txt.parse::<i64>() {
            return Value::Number(i.into());
        }
        if let Ok(u) = txt.parse::<u64>() {
            return Value::Number(u.into());
        }
    }
    Number::from_f64(n).map_or(Value::Null, Value::Number)
}

/// Um número que o SQLite guarda numa coluna TEXT (`notes.font_size`) volta como texto.
fn numerico(valor: Option<&Value>) -> Option<Value> {
    match valor {
        Some(Value::String(s)) if !js_trim(s).is_empty() => {
            let n = js_string_to_number(s);
            if n.is_finite() {
                Some(numero_js(n))
            } else {
                Some(Value::String(s.clone()))
            }
        }
        outro => outro.cloned(),
    }
}

fn dinheiro(valor: Option<&Value>) -> Option<Value> {
    Some(Value::String(money_text(valor)))
}

fn dinheiro_opcional(valor: Option<&Value>) -> Option<Value> {
    match valor {
        None | Some(Value::Null) => None,
        Some(Value::String(s)) if s.is_empty() => None,
        outro => dinheiro(outro),
    }
}

/// Tira tudo que só quer dizer "nada aqui": `null`, `''`, `false`, listas e objetos
/// vazios (o renderer e o `loadData()` discordam nisso; colapsar dá um hash só).
fn limpar(valor: Value) -> Option<Value> {
    match valor {
        Value::Null | Value::Bool(false) => None,
        Value::String(s) if s.is_empty() => None,
        Value::Array(itens) => {
            let itens: Vec<Value> = itens.into_iter().filter_map(limpar).collect();
            (!itens.is_empty()).then_some(Value::Array(itens))
        }
        Value::Object(mapa) => {
            let mapa: Map<String, Value> = mapa
                .into_iter()
                .filter_map(|(k, v)| limpar(v).map(|v| (k, v)))
                .collect();
            (!mapa.is_empty()).then_some(Value::Object(mapa))
        }
        outro => Some(outro),
    }
}

fn registro(kind: SyncKind, id: String, campos: Campos) -> SyncRecord {
    let payload = match limpar(Value::Object(campos.0)) {
        Some(Value::Object(m)) => m,
        _ => Map::new(),
    };
    let hash = hash_payload(&payload);
    SyncRecord {
        kind,
        id,
        payload,
        hash,
    }
}

fn id_de(linha: &Linha) -> String {
    js_string_of(linha.get("id"))
}

pub fn extract_data_records(fonte: &Value) -> Vec<SyncRecord> {
    let mut saida = Vec::new();
    let parte = |nome: &str| fonte.get(nome);

    for p in linhas(parte("projects")) {
        let id = id_de(p);
        saida.push(registro(
            SyncKind::Project,
            id.clone(),
            Campos::new()
                .com("id", texto(&id))
                .com("name", campo(p, "name"))
                .com("description", campo(p, "description"))
                .com("color", campo(p, "color"))
                .com("order", campo(p, "order"))
                .com("archivedAt", campo(p, "archivedAt"))
                .com("createdAt", campo(p, "createdAt"))
                .com("updatedAt", campo(p, "updatedAt")),
        ));
        for c in linhas(p.get("columns")) {
            saida.push(registro(
                SyncKind::ProjectColumn,
                id_de(c),
                Campos::new()
                    .com("id", campo(c, "id"))
                    .com("projectId", texto(&id))
                    .com("name", campo(c, "name"))
                    .com("order", campo(c, "order"))
                    .com("color", campo(c, "color")),
            ));
        }
        for l in linhas(p.get("links")) {
            saida.push(registro(
                SyncKind::ProjectLink,
                id_de(l),
                Campos::new()
                    .com("id", campo(l, "id"))
                    .com("projectId", texto(&id))
                    .com("label", campo(l, "label"))
                    .com("url", campo(l, "url")),
            ));
        }
    }

    for t in linhas(parte("tasks")) {
        let imagens: Vec<Value> = linhas(t.get("images"))
            .into_iter()
            .map(|i| {
                Value::Object(
                    Campos::new()
                        .com("id", campo(i, "id"))
                        .com("name", campo(i, "name"))
                        .com("ext", campo(i, "ext"))
                        .com("size", campo(i, "size"))
                        .com("addedAt", campo(i, "addedAt"))
                        .0,
                )
            })
            .collect();
        saida.push(registro(
            SyncKind::Task,
            id_de(t),
            Campos::new()
                .com("id", campo(t, "id"))
                .com("projectId", campo(t, "projectId"))
                .com("columnId", campo(t, "columnId"))
                .com("title", campo(t, "title"))
                .com("description", campo(t, "description"))
                .com("priority", campo(t, "priority"))
                .com("dueDate", campo(t, "dueDate"))
                .com("sprintId", campo(t, "sprintId"))
                .com("timeSpent", campo(t, "timeSpent"))
                .com("order", campo(t, "order"))
                .com("createdAt", campo(t, "createdAt"))
                .com("updatedAt", campo(t, "updatedAt"))
                .com("completedAt", campo(t, "completedAt"))
                .com("tags", lista_de_textos(conjunto_ordenado(t.get("tags"))))
                .com("images", Some(Value::Array(imagens))),
        ));
    }

    for s in linhas(parte("sprints")) {
        saida.push(registro(
            SyncKind::Sprint,
            id_de(s),
            Campos::new()
                .com("id", campo(s, "id"))
                .com("projectId", campo(s, "projectId"))
                .com("name", campo(s, "name"))
                .com("createdAt", campo(s, "createdAt"))
                .com("closedAt", campo(s, "closedAt")),
        ));
    }

    for n in linhas(parte("notes")) {
        saida.push(registro(
            SyncKind::Note,
            id_de(n),
            Campos::new()
                .com("id", campo(n, "id"))
                .com("projectId", campo(n, "projectId"))
                .com("content", campo(n, "content"))
                .com("color", campo(n, "color"))
                .com("borderStyle", estilo_de_borda(n.get("borderStyle")))
                .com("x", campo(n, "x"))
                .com("y", campo(n, "y"))
                .com("width", campo(n, "width"))
                .com("height", campo(n, "height"))
                .com("taskId", campo(n, "taskId"))
                .com("taskIds", campo(n, "taskIds"))
                .com("goalIds", campo(n, "goalIds"))
                .com("fontSize", numerico(n.get("fontSize")))
                .com("type", campo(n, "type"))
                .com("completedAt", campo(n, "completedAt"))
                .com("createdAt", campo(n, "createdAt"))
                .com("updatedAt", campo(n, "updatedAt"))
                .com(
                    "connections",
                    lista_de_textos(conjunto_ordenado(n.get("connections"))),
                ),
        ));
    }

    for g in linhas(parte("goals")) {
        let id = id_de(g);
        let tipo = match g.get("kind").and_then(Value::as_str) {
            Some(k @ ("completion" | "quantity")) => texto(k),
            _ => None,
        };
        saida.push(registro(
            SyncKind::Goal,
            id.clone(),
            Campos::new()
                .com("id", texto(&id))
                .com("title", campo(g, "title"))
                .com("kind", tipo)
                .com("target", campo(g, "target"))
                .com("unit", campo(g, "unit"))
                .com("color", campo(g, "color"))
                .com("projectId", campo(g, "projectId"))
                .com("createdAt", campo(g, "createdAt"))
                .com("updatedAt", campo(g, "updatedAt")),
        ));
        for e in linhas(g.get("entries")) {
            saida.push(registro(
                SyncKind::GoalEntry,
                id_de(e),
                Campos::new()
                    .com("id", campo(e, "id"))
                    .com("goalId", texto(&id))
                    .com("date", campo(e, "date"))
                    .com("label", campo(e, "label"))
                    .com("value", campo(e, "value"))
                    .com("createdAt", campo(e, "createdAt")),
            ));
        }
    }

    for h in linhas(parte("habits")) {
        let id = id_de(h);
        saida.push(registro(
            SyncKind::Habit,
            id.clone(),
            Campos::new()
                .com("id", texto(&id))
                .com("name", campo(h, "name"))
                .com("color", campo(h, "color"))
                .com("createdAt", campo(h, "createdAt"))
                .com("updatedAt", campo(h, "updatedAt")),
        ));
        for data in conjunto_ordenado(h.get("completions")) {
            saida.push(registro(
                SyncKind::HabitCompletion,
                format!("{id}:{data}"),
                Campos::new()
                    .com("habitId", texto(&id))
                    .com("date", texto(&data)),
            ));
        }
    }

    for fp in linhas(parte("financialProfiles")) {
        saida.push(registro(
            SyncKind::FinancialProfile,
            id_de(fp),
            Campos::new()
                .com("id", campo(fp, "id"))
                .com("name", campo(fp, "name"))
                .com("createdAt", campo(fp, "createdAt"))
                .com("updatedAt", campo(fp, "updatedAt"))
                .com("customCategories", campo(fp, "customCategories"))
                .com("savedSources", campo(fp, "savedSources"))
                .com("savedCounterparties", campo(fp, "savedCounterparties")),
        ));
    }

    for ft in linhas(parte("lists")) {
        let tabela = id_de(ft);
        saida.push(registro(
            SyncKind::FinancialTable,
            tabela.clone(),
            Campos::new()
                .com("id", texto(&tabela))
                .com("name", campo(ft, "name"))
                .com("currency", campo(ft, "currency"))
                .com("createdAt", campo(ft, "createdAt"))
                .com("updatedAt", campo(ft, "updatedAt"))
                .com("profileId", campo(ft, "profileId"))
                .com("provider", campo(ft, "provider"))
                .com("actualBalance", dinheiro_opcional(ft.get("actualBalance")))
                .com(
                    "actualBalanceUpdatedAt",
                    campo(ft, "actualBalanceUpdatedAt"),
                ),
        ));
        for d in linhas(ft.get("debts")) {
            saida.push(registro(
                SyncKind::FinancialDebt,
                id_de(d),
                Campos::new()
                    .com("id", campo(d, "id"))
                    .com("tableId", texto(&tabela))
                    .com("name", campo(d, "name"))
                    .com("originalAmount", dinheiro(d.get("originalAmount")))
                    .com("remainingAmount", dinheiro(d.get("remainingAmount")))
                    .com("createdAt", campo(d, "createdAt"))
                    .com("updatedAt", campo(d, "updatedAt"))
                    .com("completedAt", campo(d, "completedAt")),
            ));
        }
        for tx in linhas(ft.get("transactions")) {
            saida.push(registro(
                SyncKind::Transaction,
                id_de(tx),
                Campos::new()
                    .com("id", campo(tx, "id"))
                    .com("tableId", texto(&tabela))
                    .com("description", campo(tx, "description"))
                    .com("amount", dinheiro(tx.get("amount")))
                    .com("type", campo(tx, "type"))
                    .com("date", campo(tx, "date"))
                    .com("category", campo(tx, "category"))
                    .com("fromShopping", campo(tx, "fromShopping"))
                    .com("linkedTransactionId", campo(tx, "linkedTransactionId"))
                    .com("source", campo(tx, "source"))
                    .com(
                        "details",
                        Some(Value::Array(transaction_details(tx.get("details")))),
                    )
                    .com("receiptFileIds", campo(tx, "receiptFileIds"))
                    .com("bankReference", campo(tx, "bankReference"))
                    .com("counterparty", campo(tx, "counterparty"))
                    .com("createdAt", campo(tx, "createdAt"))
                    .com("updatedAt", campo(tx, "updatedAt"))
                    .com("reconciledAt", campo(tx, "reconciledAt"))
                    .com("audit", campo(tx, "audit"))
                    .com("currencyTransferId", campo(tx, "currencyTransferId"))
                    .com("currencyTransferFee", campo(tx, "currencyTransferFee"))
                    .com(
                        "currencyTransferFeeCurrency",
                        campo(tx, "currencyTransferFeeCurrency"),
                    )
                    .com("debtId", campo(tx, "debtId")),
            ));
        }
        for i in linhas(ft.get("items")) {
            saida.push(registro(
                SyncKind::ShoppingItem,
                id_de(i),
                Campos::new()
                    .com("id", campo(i, "id"))
                    .com("tableId", texto(&tabela))
                    .com("name", campo(i, "name"))
                    .com("qty", campo(i, "qty"))
                    .com("price", dinheiro_opcional(i.get("price")))
                    .com("done", campo(i, "done"))
                    .com("link", campo(i, "link"))
                    .com("linkedTransactionId", campo(i, "linkedTransactionId")),
            ));
        }
        for fg in linhas(ft.get("goals")) {
            saida.push(registro(
                SyncKind::FinancialGoal,
                id_de(fg),
                Campos::new()
                    .com("id", campo(fg, "id"))
                    .com("tableId", texto(&tabela))
                    .com("name", campo(fg, "name"))
                    .com("targetAmount", dinheiro(fg.get("targetAmount")))
                    .com("targetMonth", campo(fg, "targetMonth"))
                    .com("targetYear", campo(fg, "targetYear"))
                    .com("completedAt", campo(fg, "completedAt"))
                    .com("completionNote", campo(fg, "completionNote")),
            ));
        }
        for ys in linhas(ft.get("yieldSources")) {
            saida.push(registro(
                SyncKind::YieldSource,
                id_de(ys),
                Campos::new()
                    .com("id", campo(ys, "id"))
                    .com("tableId", texto(&tabela))
                    .com("name", campo(ys, "name"))
                    .com("createdAt", campo(ys, "createdAt")),
            ));
        }
        for ye in linhas(ft.get("yieldEntries")) {
            saida.push(registro(
                SyncKind::YieldEntry,
                id_de(ye),
                Campos::new()
                    .com("id", campo(ye, "id"))
                    .com("tableId", texto(&tabela))
                    .com("sourceId", campo(ye, "sourceId"))
                    .com("date", campo(ye, "date"))
                    .com("amount", dinheiro(ye.get("amount")))
                    .com("createdAt", campo(ye, "createdAt")),
            ));
        }
    }

    for f in linhas(parte("files")) {
        saida.push(registro(
            SyncKind::File,
            id_de(f),
            Campos::new()
                .com("id", campo(f, "id"))
                .com("name", campo(f, "name"))
                .com("ext", campo(f, "ext"))
                .com("size", campo(f, "size"))
                .com("createdAt", campo(f, "createdAt"))
                .com("projectId", campo(f, "projectId")),
        ));
    }

    for tb in linhas(parte("timeBlocks")) {
        saida.push(registro(
            SyncKind::TimeBlock,
            id_de(tb),
            Campos::new()
                .com("id", campo(tb, "id"))
                .com("date", campo(tb, "date"))
                .com("startTime", campo(tb, "startTime"))
                .com("endTime", campo(tb, "endTime"))
                .com("title", campo(tb, "title"))
                .com("description", campo(tb, "description"))
                .com("taskId", campo(tb, "taskId"))
                .com("habitId", campo(tb, "habitId"))
                .com("type", campo(tb, "type"))
                .com("color", campo(tb, "color"))
                .com("borderStyle", estilo_de_borda(tb.get("borderStyle")))
                .com("order", campo(tb, "order"))
                .com("createdAt", campo(tb, "createdAt"))
                .com("updatedAt", campo(tb, "updatedAt")),
        ));
    }

    for r in linhas(parte("routines")) {
        saida.push(registro(
            SyncKind::Routine,
            id_de(r),
            Campos::new()
                .com("id", campo(r, "id"))
                .com("title", campo(r, "title"))
                .com("description", campo(r, "description"))
                .com("startTime", campo(r, "startTime"))
                .com("endTime", campo(r, "endTime"))
                .com("daysOfWeek", campo(r, "daysOfWeek"))
                .com("color", campo(r, "color"))
                .com("borderStyle", estilo_de_borda(r.get("borderStyle")))
                .com("active", campo(r, "active"))
                .com("createdAt", campo(r, "createdAt"))
                .com("updatedAt", campo(r, "updatedAt")),
        ));
    }

    saida
}

/// A contagem e o último acesso de uma memória são deste aparelho e nunca viram versão.
pub fn extract_memory_records(memorias: &Value) -> Vec<SyncRecord> {
    let Some(itens) = memorias.as_array() else {
        return Vec::new();
    };
    itens
        .iter()
        .map(|m| {
            let vazio = Map::new();
            let m = m.as_object().unwrap_or(&vazio);
            registro(
                SyncKind::Memory,
                id_de(m),
                Campos::new()
                    .com("id", campo(m, "id"))
                    .com("projectId", campo(m, "projectId"))
                    .com("type", campo(m, "type"))
                    .com("title", campo(m, "title"))
                    .com("body", campo(m, "body"))
                    .com("tags", lista_de_textos(conjunto_ordenado(m.get("tags"))))
                    .com("pinned", campo(m, "pinned"))
                    .com("source", campo(m, "source"))
                    .com("createdAt", campo(m, "createdAt"))
                    .com("updatedAt", campo(m, "updatedAt"))
                    .com("archivedAt", campo(m, "archivedAt")),
            )
        })
        .collect()
}
