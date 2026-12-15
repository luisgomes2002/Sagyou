use crate::error::SyncError;
use crate::ports::RandomSource;

/// O gerador do sistema operacional (`getrandom`).
#[derive(Debug, Default, Clone, Copy)]
pub struct OsRandom;

impl RandomSource for OsRandom {
    fn fill(&mut self, out: &mut [u8]) -> Result<(), SyncError> {
        getrandom::fill(out).map_err(|_| SyncError::Random)
    }
}
