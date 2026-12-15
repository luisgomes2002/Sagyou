//! Cada regra provada nos dois sentidos: o workspace real passa (tests/regras.rs) e
#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    reason = "arquivo de teste: falhar alto é o objetivo"
)]
//! cada fixture de `archfixture/`, que viola uma regra de propósito, falha exatamente nela.
use std::collections::BTreeSet;
use std::path::Path;

use archcheck::{Workspace, regras_do_sagyou, verificar_todas};

fn violadas(fixture: &str, dinheiro: &[&str]) -> BTreeSet<String> {
    let raiz = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("tests")
        .join("archfixture")
        .join(fixture);
    let ws = Workspace::carregar(&raiz).expect("fixture carrega");
    verificar_todas(&regras_do_sagyou(dinheiro), &ws)
        .into_iter()
        .map(|v| v.regra)
        .collect()
}

fn so(nome: &str) -> BTreeSet<String> {
    BTreeSet::from([nome.to_string()])
}

#[test]
fn aresta_que_desce_derruba() {
    assert_eq!(violadas("aresta-core-sync", &[]), so("core-isolado"));
}

#[test]
fn aresta_entre_irmaos_derruba() {
    assert_eq!(
        violadas("aresta-agent-remote", &[]),
        so("agent-nao-conhece-remote")
    );
}

#[test]
fn core_com_io_derruba() {
    assert_eq!(violadas("core-tokio", &[]), so("core-isolado"));
}

#[test]
fn napi_fora_das_cascas_derruba() {
    assert_eq!(violadas("store-napi", &[]), so("napi-e-gpui-so-nas-cascas"));
}

#[test]
fn dominio_usando_adapter_derruba_e_o_teste_nao_conta() {
    assert_eq!(violadas("domain-usa-adapters", &[]), so("dominio-puro"));
}

#[test]
fn dominio_chegando_na_porta_por_super_derruba() {
    assert_eq!(
        violadas("domain-usa-ports-por-super", &[]),
        so("dominio-puro")
    );
}

#[test]
fn dominio_com_disco_por_caminho_qualificado_derruba() {
    assert_eq!(violadas("domain-usa-std-fs", &[]), so("dominio-puro"));
}

#[test]
fn sorteio_no_dominio_fora_da_porta_derruba() {
    assert_eq!(violadas("domain-usa-osrng", &[]), so("dominio-puro"));
}

#[test]
fn porta_conhecendo_adapter_derruba() {
    assert_eq!(
        violadas("ports-usa-adapters", &[]),
        so("portas-nao-conhecem-implementacao")
    );
}

#[test]
fn println_fora_das_cascas_derruba() {
    assert_eq!(
        violadas("println-no-core", &[]),
        so("sem-print-fora-das-cascas")
    );
}

#[test]
fn float_em_modulo_de_dinheiro_derruba_so_quando_listado() {
    assert_eq!(
        violadas("f64-em-dinheiro", &["core::dinheiro"]),
        so("dinheiro-sem-float")
    );
    assert!(violadas("f64-em-dinheiro", &[]).is_empty());
}

#[test]
fn excecao_precisa_de_motivo_e_prazo() {
    use archcheck::crates;
    let raiz = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("tests")
        .join("archfixture")
        .join("core-tokio");
    let ws = Workspace::carregar(&raiz).expect("fixture carrega");
    let regra = || {
        crates()
            .que()
            .se_chamam(&["core"])
            .nao_devem()
            .depender_de(&["tokio"])
            .nomeada("teste")
            .porque("teste")
    };
    assert!(
        regra()
            .exceto("core", "medição", "Rust 2")
            .verificar(&ws)
            .is_empty()
    );
    let sem_motivo = regra().exceto("core", " ", "Rust 2").verificar(&ws);
    assert_eq!(sem_motivo.len(), 1);
    assert!(
        sem_motivo[0]
            .detalhe
            .contains("exceção sem motivo ou prazo")
    );
}
