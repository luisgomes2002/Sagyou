//! As regras de arquitetura do workspace real: tem de dar zero violações.
#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    reason = "arquivo de teste: falhar alto é o objetivo"
)]
use std::path::{Path, PathBuf};

use archcheck::{Workspace, regras_do_sagyou, verificar_todas};

fn raiz() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join("..")
}

#[test]
fn o_workspace_respeita_todas_as_regras() {
    let ws = Workspace::carregar(&raiz()).expect("workspace carrega");
    let violacoes = verificar_todas(&regras_do_sagyou(&[]), &ws);
    let texto: Vec<String> = violacoes.iter().map(ToString::to_string).collect();
    assert!(violacoes.is_empty(), "violações:\n{}", texto.join("\n"));
}

#[test]
fn o_modelo_enxerga_os_sete_crates_e_as_arestas() {
    let ws = Workspace::carregar(&raiz()).expect("workspace carrega");
    let nomes: Vec<&str> = ws.crates.iter().map(|c| c.nome.as_str()).collect();
    for nome in [
        "core", "store", "sync", "agent", "remote", "bindings", "app",
    ] {
        assert!(nomes.contains(&nome), "falta o crate {nome}: {nomes:?}");
    }
    let sync = ws.crates.iter().find(|c| c.nome == "sync").expect("sync");
    assert!(sync.deps.iter().any(|d| d == "core"));
}

#[test]
fn o_mapa_gerado_esta_em_dia() {
    let ws = Workspace::carregar(&raiz()).expect("workspace carrega");
    let commitado = std::fs::read_to_string(raiz().join("docs").join("rust-crates.md"))
        .unwrap_or_default()
        .replace("\r\n", "\n");
    assert_eq!(
        commitado,
        archcheck::gerar_mapa(&ws),
        "docs/rust-crates.md está defasado: rode `cargo run -p archcheck -- gerar`"
    );
}
