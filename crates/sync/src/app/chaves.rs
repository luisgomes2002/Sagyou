//! Os dois pontos do sync que sorteiam bytes: a chave nova e o nonce de cada lote.
use crate::domain::cripto::{KEY_BYTES, NONCE_BYTES, seal_batch_with_nonce};
use crate::error::SyncError;
use crate::ports::RandomSource;

/// Uma chave de sync nova (só no primeiro aparelho; nunca derivada da senha do app).
pub fn new_sync_key(random: &mut impl RandomSource) -> Result<[u8; KEY_BYTES], SyncError> {
    let mut chave = [0u8; KEY_BYTES];
    random.fill(&mut chave)?;
    Ok(chave)
}

/// `sealBatch`: sorteia um nonce novo e sela.
pub fn seal_batch(
    enc_key: &[u8; KEY_BYTES],
    opaque_id: &str,
    batch_id: &str,
    plain: &[u8],
    random: &mut impl RandomSource,
) -> Result<String, SyncError> {
    let mut nonce = [0u8; NONCE_BYTES];
    random.fill(&mut nonce)?;
    seal_batch_with_nonce(enc_key, opaque_id, batch_id, plain, nonce)
}
