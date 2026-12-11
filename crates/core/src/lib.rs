//! Núcleo comum do Sagyou: o único crate compartilhado.
//!
//! Recebe só o que mais de um crate usa (hoje: a semântica do JavaScript e o texto
//! de dinheiro). Puro e síncrono: sem I/O, relógio, `tokio`, `rusqlite`, `reqwest`,
//! `unsafe` nem `println!`. Não depende de nenhum crate do workspace.

#[cfg(test)]
mod tests {
    #[test]
    fn compila() {}
}
