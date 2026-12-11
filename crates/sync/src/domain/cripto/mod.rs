//! Cifra de ponta a ponta dos lotes. Uma chave de sync aleatória de 256 bits, criada
//! no primeiro aparelho e nunca derivada da senha do app, é a raiz de tudo. O HKDF a
//! divide em `enc` (sela os lotes com XChaCha20-Poly1305, nonce novo de 24 bytes a
//! cada vez) e `id` (transforma o id local do aparelho no id opaco que o servidor vê).
//! O dado associado amarra o lote ao remetente e ao id do lote, então o servidor não
//! consegue mover um lote para outro aparelho nem reenviá-lo com outro id.
//! Porta de `crypto.ts` (a parte sem sorteio: o nonce chega pronto, ver `app/`).
use std::fmt::Write as _;

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;
use chacha20poly1305::aead::{Aead, KeyInit, Payload};
use chacha20poly1305::{XChaCha20Poly1305, XNonce};
use hkdf::Hkdf;
use hmac::{Hmac, Mac};
use sha2::Sha256;

use crate::error::SyncError;

pub const NONCE_BYTES: usize = 24;
pub const KEY_BYTES: usize = 32;
const ENC_INFO: &str = "sagyou-sync-enc-v1";
const ID_INFO: &str = "sagyou-sync-id-v1";
const AUTH_INFO: &str = "sagyou-sync-auth-v1";
const PROTOCOL_VERSION: u32 = 1;

/// As duas subchaves da chave de sync.
#[derive(Clone)]
pub struct DerivedKeys {
    pub enc: [u8; KEY_BYTES],
    pub id: [u8; KEY_BYTES],
}

// Nunca imprimir chave, nem em log de depuração.
impl std::fmt::Debug for DerivedKeys {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("DerivedKeys(..)")
    }
}

fn derivar(chave: &[u8; KEY_BYTES], info: &str) -> [u8; KEY_BYTES] {
    let mut saida = [0u8; KEY_BYTES];
    // 32 bytes é bem menos que o limite do HKDF-SHA256 (255 × 32): nunca falha.
    let _ = Hkdf::<Sha256>::new(Some(&[]), chave).expand(info.as_bytes(), &mut saida);
    saida
}

pub fn derive_keys(sync_key: &[u8; KEY_BYTES]) -> DerivedKeys {
    DerivedKeys {
        enc: derivar(sync_key, ENC_INFO),
        id: derivar(sync_key, ID_INFO),
    }
}

fn hmac_hex(chave: &[u8], dado: &str) -> String {
    let mut mac = match <Hmac<Sha256> as Mac>::new_from_slice(chave) {
        Ok(m) => m,
        // HMAC aceita chave de qualquer tamanho; este ramo não acontece.
        Err(_) => return String::new(),
    };
    mac.update(dado.as_bytes());
    let mut hex = String::with_capacity(64);
    for b in mac.finalize().into_bytes() {
        let _ = write!(hex, "{b:02x}");
    }
    hex
}

/// O id que o servidor vê: HMAC do id local com a subchave `id`, 32 hex.
pub fn opaque_device_id(id_key: &[u8; KEY_BYTES], device_id: &str) -> String {
    hmac_hex(id_key, device_id).chars().take(32).collect()
}

/// Prova de que o aparelho tem a chave de sync, sem mostrá-la ao Worker.
pub fn key_proof(id_key: &[u8; KEY_BYTES]) -> String {
    hmac_hex(id_key, AUTH_INFO)
}

fn dado_associado(opaque_id: &str, batch_id: &str) -> String {
    format!("sagyou-sync|{PROTOCOL_VERSION}|{opaque_id}|{batch_id}")
}

/// Sela com o nonce dado: base64 de `nonce || cifra+tag`. O nonce precisa ser novo a
/// cada lote; quem sorteia é o caso de uso (`app::seal_batch`). ⚠️ Só do crate: reusar um
/// nonce com a mesma chave no XChaCha20-Poly1305 expõe o XOR dos textos e a chave do
/// Poly1305, então o mundo de fora só sela por `seal_batch`, que sorteia sempre.
pub(crate) fn seal_batch_with_nonce(
    enc_key: &[u8; KEY_BYTES],
    opaque_id: &str,
    batch_id: &str,
    plain: &[u8],
    nonce: [u8; NONCE_BYTES],
) -> Result<String, SyncError> {
    let aad = dado_associado(opaque_id, batch_id);
    let cifra = XChaCha20Poly1305::new(enc_key.into())
        .encrypt(
            XNonce::from_slice(&nonce),
            Payload {
                msg: plain,
                aad: aad.as_bytes(),
            },
        )
        .map_err(|_| SyncError::Decrypt)?;
    let mut saida = Vec::with_capacity(NONCE_BYTES + cifra.len());
    saida.extend_from_slice(&nonce);
    saida.extend_from_slice(&cifra);
    Ok(STANDARD.encode(saida))
}

/// Abre um lote; qualquer problema (base64, tamanho, chave, AAD, tag) é `Decrypt`.
pub fn open_batch(
    enc_key: &[u8; KEY_BYTES],
    opaque_id: &str,
    batch_id: &str,
    sealed: &str,
) -> Result<Vec<u8>, SyncError> {
    let cru = STANDARD.decode(sealed).map_err(|_| SyncError::Decrypt)?;
    if cru.len() <= NONCE_BYTES {
        return Err(SyncError::Decrypt);
    }
    let (nonce, cifra) = cru.split_at(NONCE_BYTES);
    let aad = dado_associado(opaque_id, batch_id);
    XChaCha20Poly1305::new(enc_key.into())
        .decrypt(
            XNonce::from_slice(nonce),
            Payload {
                msg: cifra,
                aad: aad.as_bytes(),
            },
        )
        .map_err(|_| SyncError::Decrypt)
}
