//! Código de pareamento (`sagyou-sync:1:<url base64url>:<chave base64url>:<convite>`) e
//! a URL do servidor. Porta de `encodePairCode`, `parsePairCode` e `normalizeServerUrl`
//! do `engine.ts`; a URL segue o WHATWG, como o `new URL` do JavaScript.
use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use sagyou_core::js_trim;
use thiserror::Error;
use url::Url;

use crate::domain::cripto::KEY_BYTES;

const PAIR_PREFIX: &str = "sagyou-sync";
const PAIR_VERSION: &str = "1";

#[derive(Debug, Error, Clone, Copy, PartialEq, Eq)]
pub enum ServerUrlError {
    /// "URL do servidor inválida."
    #[error("URL do servidor inválida")]
    Invalid,
    /// "A URL do servidor precisa começar com https://."
    #[error("a URL do servidor precisa começar com https://")]
    NotHttps,
}

/// O que um código de pareamento carrega. A chave é segredo: sem `Debug` com ela.
#[derive(Clone, PartialEq, Eq)]
pub struct PairCode {
    pub url: String,
    pub sync_key: [u8; KEY_BYTES],
    pub invite: String,
}

impl std::fmt::Debug for PairCode {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("PairCode")
            .field("url", &self.url)
            .finish_non_exhaustive()
    }
}

/// "Código de pareamento inválido."
#[derive(Debug, Error, Clone, Copy, PartialEq, Eq)]
#[error("código de pareamento inválido")]
pub struct InvalidPairCode;

pub fn normalize_server_url(raw: &str) -> Result<String, ServerUrlError> {
    let url = Url::parse(js_trim(raw)).map_err(|_| ServerUrlError::Invalid)?;
    let local = matches!(url.host_str(), Some("localhost" | "127.0.0.1"));
    let esquema = url.scheme();
    if esquema != "https" && !(esquema == "http" && local) {
        return Err(ServerUrlError::NotHttps);
    }
    let com_credencial =
        !url.username().is_empty() || url.password().is_some_and(|p| !p.is_empty());
    let com_resto =
        url.query().is_some_and(|q| !q.is_empty()) || url.fragment().is_some_and(|f| !f.is_empty());
    if com_credencial || com_resto {
        return Err(ServerUrlError::Invalid);
    }
    Ok(format!(
        "{}{}",
        url.origin().ascii_serialization(),
        url.path().trim_end_matches('/')
    ))
}

pub fn encode_pair_code(url: &str, sync_key: &[u8; KEY_BYTES], invite: &str) -> String {
    [
        PAIR_PREFIX,
        PAIR_VERSION,
        &URL_SAFE_NO_PAD.encode(url.as_bytes()),
        &URL_SAFE_NO_PAD.encode(sync_key),
        invite,
    ]
    .join(":")
}

fn convite_valido(c: &str) -> bool {
    (16..=128).contains(&c.len())
        && c.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

pub fn parse_pair_code(text: &str) -> Result<PairCode, InvalidPairCode> {
    let partes: Vec<&str> = js_trim(text).split(':').collect();
    let [prefixo, versao, url, chave, convite] = partes.as_slice() else {
        return Err(InvalidPairCode);
    };
    if *prefixo != PAIR_PREFIX || *versao != PAIR_VERSION {
        return Err(InvalidPairCode);
    }
    let bytes_url = URL_SAFE_NO_PAD.decode(url).map_err(|_| InvalidPairCode)?;
    // O `strFromU8` do fflate troca bytes inválidos por U+FFFD, como o `lossy`.
    let url =
        normalize_server_url(&String::from_utf8_lossy(&bytes_url)).map_err(|_| InvalidPairCode)?;
    let sync_key: [u8; KEY_BYTES] = URL_SAFE_NO_PAD
        .decode(chave)
        .map_err(|_| InvalidPairCode)?
        .try_into()
        .map_err(|_| InvalidPairCode)?;
    if !convite_valido(convite) {
        return Err(InvalidPairCode);
    }
    Ok(PairCode {
        url,
        sync_key,
        invite: (*convite).to_string(),
    })
}
