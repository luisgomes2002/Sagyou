pub fn nonce() {
    let _ = chacha20poly1305::aead::OsRng;
    let _ = rand_core::RngCore::next_u32;
}
