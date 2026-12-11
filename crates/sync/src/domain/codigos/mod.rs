//! Os códigos que o usuário copia: o de recuperação (a chave de sync em base32 com
//! checksum, mais a URL do Worker) e o de pareamento (`sagyou-sync:1:<url>:<chave>:<convite>`,
//! também como QR), e a URL do servidor como o app a guarda.
mod pareamento;
mod recuperacao;

pub use pareamento::{
    InvalidPairCode, PairCode, ServerUrlError, encode_pair_code, normalize_server_url,
    parse_pair_code,
};
pub use recuperacao::{RecoveryCodeError, from_recovery_code, to_recovery_code};
