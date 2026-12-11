//! Portas: os efeitos de que o sync precisa, como traits definidas aqui (pelo lado da
//! regra), nunca pelo adapter. Quem implementa fica em `adapters/`; o teste usa um falso.
mod aleatorio;

pub use aleatorio::RandomSource;
