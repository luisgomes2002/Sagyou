//! Núcleo comum do Sagyou: o único crate compartilhado.
//!
//! Recebe só o que mais de um crate usa: a semântica do JavaScript (`js`) e o texto de
//! dinheiro (`money_text`). Puro e síncrono: sem I/O, relógio, `tokio`, `rusqlite`,
//! `reqwest`, `unsafe` nem `println!`. Não depende de nenhum crate do workspace.
mod js;
mod money_text;

pub use js::{
    js_cmp, js_is_space, js_len, js_number_to_string, js_string_of, js_string_to_number, js_trim,
};
pub use money_text::{money_text, transaction_details};
