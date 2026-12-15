//! Casos de uso: orquestram domínio e portas. É a única camada que chama porta.
mod chaves;

pub use chaves::{new_sync_key, seal_batch};
