//! As regras de arquitetura do Sagyou (spec `docs/specs/2026-12-09-rust-arquitetura.md`).
use crate::regra::{Regra, crates, modulos};

/// Módulos de dinheiro: nenhum `f32`/`f64` neles. Vazia até a Rust 2 (o
/// `core::js` usa `f64` só para imitar o `Number` do JavaScript, não para contas).
pub const MODULOS_DE_DINHEIRO: &[&str] = &[];

const CASCAS: &[&str] = &["bindings", "app"];
const IO_NO_CORE: &[&str] = &[
    "tokio",
    "rusqlite",
    "reqwest",
    "getrandom",
    "napi",
    "napi-derive",
    "gpui",
];
const SO_NAS_CASCAS: &[&str] = &[
    "napi",
    "napi-derive",
    "napi-build",
    "gpui",
    "gpui-component",
];

/// Todas as regras do projeto. `dinheiro` é a lista de módulos de dinheiro (os testes
/// passam a sua para provar a regra; o projeto usa `MODULOS_DE_DINHEIRO`).
pub fn regras_do_sagyou(dinheiro: &[&str]) -> Vec<Regra> {
    let mut core_proibido = vec!["store", "sync", "agent", "remote", "bindings", "app"];
    core_proibido.extend_from_slice(IO_NO_CORE);
    vec![
        // ── Camadas: a seta só sobe, irmãos não se conhecem ─────────────────────
        crates()
            .que()
            .se_chamam(&["core"])
            .nao_devem()
            .depender_de(&core_proibido)
            .nomeada("core-isolado")
            .porque("o core é o núcleo comum: puro, sem I/O e sem depender de nenhum crate"),
        crates()
            .que()
            .se_chamam(&["store"])
            .nao_devem()
            .depender_de(&["sync", "agent", "remote", "bindings", "app"])
            .nomeada("store-so-conhece-core")
            .porque("store e sync são irmãos: o que for comum desce para o core"),
        crates()
            .que()
            .se_chamam(&["sync"])
            .nao_devem()
            .depender_de(&["store", "agent", "remote", "bindings", "app"])
            .nomeada("sync-so-conhece-core")
            .porque("store e sync são irmãos: o que for comum desce para o core"),
        crates()
            .que()
            .se_chamam(&["agent"])
            .nao_devem()
            .depender_de(&["remote", "bindings", "app"])
            .nomeada("agent-nao-conhece-remote")
            .porque("agent e remote são irmãos; as cascas ficam acima de todos"),
        crates()
            .que()
            .se_chamam(&["remote"])
            .nao_devem()
            .depender_de(&["agent", "bindings", "app"])
            .nomeada("remote-nao-conhece-agent")
            .porque("agent e remote são irmãos; as cascas ficam acima de todos"),
        crates()
            .que()
            .se_chamam(CASCAS)
            .nao_devem()
            .depender_de(CASCAS)
            .nomeada("cascas-nao-se-conhecem")
            .porque("bindings (Electron) e app (GPUI) são cascas independentes"),
        crates()
            .que()
            .nao_se_chamam(CASCAS)
            .nao_devem()
            .depender_de(SO_NAS_CASCAS)
            .nomeada("napi-e-gpui-so-nas-cascas")
            .porque("só as cascas falam com o Electron ou desenham tela"),
        // ── Módulos: domínio puro, portas e adaptadores ─────────────────────────
        modulos()
            .que()
            .estao_em("*::domain::**")
            .nao_devem()
            .usar(&[
                "*::adapters::**",
                "*::app::**",
                "*::ports::**",
                "getrandom::**",
                "**::OsRng",
                "rand_core::**",
                "rand::**",
                "std::time::**",
                "std::fs::**",
                "std::net::**",
                "std::process::**",
                "std::env::**",
                "tokio::**",
                "rusqlite::**",
                "reqwest::**",
            ])
            .nomeada("dominio-puro")
            .porque(
                "o domínio é regra pura: recebe dados e devolve resultado, sem efeito nem porta",
            ),
        modulos()
            .que()
            .estao_em("*::ports::**")
            .nao_devem()
            .usar(&["*::adapters::**", "*::app::**"])
            .nomeada("portas-nao-conhecem-implementacao")
            .porque("a porta é definida pelo domínio; quem a implementa é o adapter"),
        modulos()
            .que()
            .estao_em("*::adapters::**")
            .nao_devem()
            .usar(&["*::app::**"])
            .nomeada("adapters-nao-chamam-casos-de-uso")
            .porque("adapter implementa porta e nunca chama caso de uso"),
        modulos()
            .que()
            .nao_estao_em(&["bindings::**", "app::**", "archcheck::**"])
            .nao_devem()
            .chamar_macros(&["println", "eprintln", "print", "eprint", "dbg"])
            .nomeada("sem-print-fora-das-cascas")
            .porque("log só pelo Logger; imprimir é coisa das cascas"),
        modulos()
            .que()
            .estao_em_lista(dinheiro)
            .nao_devem()
            .usar_tipos(&["f32", "f64"])
            .nomeada("dinheiro-sem-float")
            .porque("dinheiro é decimal, nunca float"),
    ]
}
