//! Código de recuperação: base32 RFC 4648 sem padding. A chave dá 52 caracteres, um
//! checksum de 2 bytes do SHA-256 da chave dá mais 4, impressos em 14 grupos de 4 numa
//! linha, com a URL do servidor na linha seguinte. Igual ao `crypto.ts` byte a byte.
use sagyou_core::{js_is_space, js_trim};
use sha2::{Digest, Sha256};
use thiserror::Error;

use crate::domain::cripto::KEY_BYTES;

const BASE32: &[u8; 32] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const KEY_CHARS: usize = 52;
const CHECKSUM_CHARS: usize = 4;

/// As mesmas quatro falhas do TypeScript (`invalid recovery code …`).
#[derive(Debug, Error, Clone, Copy, PartialEq, Eq)]
pub enum RecoveryCodeError {
    #[error("tamanho do código de recuperação inválido")]
    Length,
    #[error("caractere inválido no código de recuperação")]
    Character,
    #[error("checksum do código de recuperação não confere")]
    Checksum,
    #[error("URL do código de recuperação inválida")]
    Url,
}

fn base32(bytes: &[u8]) -> String {
    let mut bits = 0u32;
    let mut valor = 0u32;
    let mut saida = String::new();
    for &b in bytes {
        valor = (valor << 8) | u32::from(b);
        bits += 8;
        while bits >= 5 {
            saida.push(char::from(BASE32[((valor >> (bits - 5)) & 31) as usize]));
            bits -= 5;
        }
        // Só os últimos bits importam; evita estourar o u32 numa chave longa.
        valor &= (1 << bits) - 1;
    }
    if bits > 0 {
        saida.push(char::from(BASE32[((valor << (5 - bits)) & 31) as usize]));
    }
    saida
}

/// `fromBase32`, por ponto de código como o `for…of` do JavaScript; um surrogate
/// solto (de um emoji cortado ao meio) é caractere inválido.
fn de_base32(unidades: &[u16]) -> Result<[u8; KEY_BYTES], RecoveryCodeError> {
    let mut saida = [0u8; KEY_BYTES];
    let mut bits = 0u32;
    let mut valor = 0u32;
    let mut indice = 0usize;
    for c in char::decode_utf16(unidades.iter().copied()) {
        let c = c.map_err(|_| RecoveryCodeError::Character)?;
        let digito = u8::try_from(c)
            .ok()
            .and_then(|b| BASE32.iter().position(|&x| x == b))
            .ok_or(RecoveryCodeError::Character)? as u32;
        valor = ((valor << 5) | digito) & 0xffff;
        bits += 5;
        if bits >= 8 {
            if indice < KEY_BYTES {
                saida[indice] = ((valor >> (bits - 8)) & 0xff) as u8;
            }
            indice += 1;
            bits -= 8;
        }
    }
    if indice != KEY_BYTES {
        return Err(RecoveryCodeError::Length);
    }
    Ok(saida)
}

fn checksum(chave: &[u8]) -> String {
    let digest = Sha256::digest(chave);
    base32(&digest[..2]).chars().take(CHECKSUM_CHARS).collect()
}

pub fn to_recovery_code(key: &[u8; KEY_BYTES], url: &str) -> String {
    let caracteres = base32(key) + &checksum(key);
    let grupos: Vec<String> = caracteres
        .as_bytes()
        .chunks(4)
        .filter(|g| g.len() == 4)
        .map(|g| String::from_utf8_lossy(g).into_owned())
        .collect();
    format!("{}\n{url}", grupos.join("-"))
}

/// `^https://\S+$`, com o `\S` do JavaScript.
fn url_valida(url: &str) -> bool {
    url.strip_prefix("https://")
        .is_some_and(|resto| !resto.is_empty() && !resto.chars().any(js_is_space))
}

pub fn from_recovery_code(text: &str) -> Result<([u8; KEY_BYTES], String), RecoveryCodeError> {
    // `text.trim().split(/\r?\n/)`.
    let aparado = js_trim(text);
    let mut linhas = aparado
        .split('\n')
        .map(|l| l.strip_suffix('\r').unwrap_or(l));
    let primeira = linhas.next().unwrap_or("");
    let resto: String = linhas.collect();

    let limpa: String = primeira
        .to_uppercase()
        .chars()
        .filter(|&c| c != '-' && !js_is_space(c))
        .collect();
    let unidades: Vec<u16> = limpa.encode_utf16().collect();
    if unidades.len() != KEY_CHARS + CHECKSUM_CHARS {
        return Err(RecoveryCodeError::Length);
    }
    let chave = de_base32(&unidades[..KEY_CHARS])?;
    let conferido = String::from_utf16(&unidades[KEY_CHARS..]).unwrap_or_default();
    if checksum(&chave) != conferido {
        return Err(RecoveryCodeError::Checksum);
    }
    let url = js_trim(&resto).to_string();
    if !url_valida(&url) {
        return Err(RecoveryCodeError::Url);
    }
    Ok((chave, url))
}
