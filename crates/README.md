# Crates Rust do Sagyou

Código **dormente**: nada no desktop nem no celular chama estes crates até o sistema
inteiro estar 1 para 1 com o TypeScript, que continua sendo a referência de
comportamento. Regras: `docs/specs/2026-12-09-rust-arquitetura.md` (camadas, DDD,
erros), `docs/specs/2026-12-09-rust-workspace-ci.md` (workspace e CI) e
`docs/specs/2026-12-11-rust-sync.md` (o crate sync).

```
core            o único compartilhado: puro, síncrono, sem I/O
  ▲
store   sync    efeitos por portas (traits); store = SQLite, sync = protocolo
  ▲      ▲
agent   remote  processos, rede, segurança; usam store e sync
  ▲      ▲
bindings  app   cascas finas: napi-rs (Electron) e GPUI (UI)
```

A seta só sobe; irmãos da mesma camada não se conhecem. O `archcheck` (um "ArchUnit"
do workspace) prova isso e as regras de módulo (`domain/` sem `adapters/`, por
exemplo) em `cargo test`. O mapa gerado está em `docs/rust-crates.md`.

Comandos (da raiz):

```bash
cargo fmt --all --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
cargo deny check
cargo run -p archcheck -- gerar   # regenera docs/rust-crates.md
```

Mudou uma regra de sync no TypeScript (`packages/core/src/sync/` ou `money-text.ts`)?
Regenere os vetores com `UPDATE_RUST_VECTORS=1 npm test -w @sagyou/core -- rust-sync-vectors`
e ajuste o Rust no mesmo PR.
