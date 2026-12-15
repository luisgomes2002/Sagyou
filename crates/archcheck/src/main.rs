//! `cargo run -p archcheck -- gerar`: regenera `docs/rust-crates.md`.
use std::io::Write as _;
use std::path::Path;
use std::process::ExitCode;

fn main() -> ExitCode {
    let raiz = Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join("..");
    let mut erro = std::io::stderr();
    if std::env::args().nth(1).as_deref() != Some("gerar") {
        let _ = writeln!(erro, "uso: cargo run -p archcheck -- gerar");
        return ExitCode::from(2);
    }
    let ws = match archcheck::Workspace::carregar(&raiz) {
        Ok(ws) => ws,
        Err(e) => {
            let _ = writeln!(erro, "{e}");
            return ExitCode::FAILURE;
        }
    };
    let destino = raiz.join("docs").join("rust-crates.md");
    if let Err(e) = std::fs::write(&destino, archcheck::gerar_mapa(&ws)) {
        let _ = writeln!(erro, "não consegui gravar {}: {e}", destino.display());
        return ExitCode::FAILURE;
    }
    ExitCode::SUCCESS
}
