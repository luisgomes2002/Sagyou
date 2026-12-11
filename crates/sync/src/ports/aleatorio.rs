use crate::error::SyncError;

/// Bytes aleatórios seguros. Falhar é `Err(SyncError::Random)`: nunca devolver o
/// buffer como estava (zerado) fingindo que sorteou.
pub trait RandomSource {
    fn fill(&mut self, out: &mut [u8]) -> Result<(), SyncError>;
}
