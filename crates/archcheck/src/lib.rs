//! O "ArchUnit" do workspace Rust do Sagyou.
//!
//! `modelo` lê o workspace (crates pelos `Cargo.toml`, módulos pelo `syn`); `regra` é a
//! API fluente (`crates().que()…`, `modulos().que()…`); `sagyou` traz as regras do
//! projeto (spec Rust 0) e `mapa` gera `docs/rust-crates.md`. Cada regra é provada nos
//! dois sentidos: o workspace real passa (`tests/regras.rs`) e uma fixture que a viola
//! falha (`tests/prova.rs`).
mod mapa;
mod modelo;
mod regra;
mod sagyou;

pub use mapa::gerar_mapa;
pub use modelo::{Crate, ErroArch, Modulo, Workspace, casa};
pub use regra::{
    Crates, CratesNaoDevem, Modulos, ModulosNaoDevem, Regra, Violacao, crates, modulos,
    verificar_todas,
};
pub use sagyou::{MODULOS_DE_DINHEIRO, regras_do_sagyou};
