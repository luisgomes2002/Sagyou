//! Adapters: as implementações reais das portas (o sistema operacional). Só eles
//! tocam o sistema; o `archcheck` prova que o domínio não os conhece.
mod os_random;

pub use os_random::OsRandom;
