//! Gera `docs/rust-crates.md` a partir do código: ninguém desenha o mapa à mão, e um
//! teste falha se o arquivo commitado estiver defasado.
use std::collections::BTreeSet;
use std::fmt::Write as _;

use crate::modelo::Workspace;

/// O módulo do workspace mais longo que é prefixo do caminho usado (`core::js::js_trim`
/// → `core::js`), ou `None` se o caminho não é do workspace.
fn modulo_de(ws: &Workspace, usado: &str) -> Option<String> {
    let crate_nome = usado.split("::").next()?;
    let c = ws.crate_(crate_nome)?;
    c.modulos
        .iter()
        .map(|m| m.caminho.as_str())
        .filter(|m| usado == *m || usado.starts_with(&format!("{m}::")))
        .max_by_key(|m| m.len())
        .map(str::to_string)
}

pub fn gerar_mapa(ws: &Workspace) -> String {
    let nomes: BTreeSet<&str> = ws.crates.iter().map(|c| c.nome.as_str()).collect();
    let mut s = String::new();
    s.push_str("# Crates Rust (gerado)\n\n");
    s.push_str(
        "<!-- Gerado por `cargo run -p archcheck -- gerar` a partir do código. Não edite à mão: \
         um teste compara. -->\n\n",
    );
    s.push_str("O código Rust é dormente: nada no app o chama até o sistema estar 1 para 1.\n\n");
    s.push_str("## Crates\n\n| Crate | Pacote | Usa do workspace | Dependências externas |\n");
    s.push_str("| --- | --- | --- | --- |\n");
    for c in &ws.crates {
        let (internas, externas): (Vec<&str>, Vec<&str>) = c
            .deps
            .iter()
            .map(String::as_str)
            .partition(|d| nomes.contains(d));
        let lista = |v: &[&str]| {
            if v.is_empty() {
                "—".to_string()
            } else {
                v.join(", ")
            }
        };
        let _ = writeln!(
            s,
            "| `{}` | `{}` | {} | {} |",
            c.nome,
            c.pacote,
            lista(&internas),
            lista(&externas)
        );
    }
    s.push_str("\n## Módulos\n\nCada módulo e os módulos do workspace que ele usa.\n");
    for c in &ws.crates {
        let _ = write!(s, "\n### `{}`\n\n", c.nome);
        for m in &c.modulos {
            let usados: BTreeSet<String> = m
                .usa
                .iter()
                .filter_map(|u| modulo_de(ws, u))
                .filter(|u| *u != m.caminho)
                .collect();
            if usados.is_empty() {
                let _ = writeln!(s, "- `{}`", m.caminho);
            } else {
                let lista: Vec<String> = usados.iter().map(|u| format!("`{u}`")).collect();
                let _ = writeln!(s, "- `{}` → {}", m.caminho, lista.join(", "));
            }
        }
    }
    s
}
