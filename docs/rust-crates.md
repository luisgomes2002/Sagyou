# Crates Rust (gerado)

<!-- Gerado por `cargo run -p archcheck -- gerar` a partir do código. Não edite à mão: um teste compara. -->

O código Rust é dormente: nada no app o chama até o sistema estar 1 para 1.

## Crates

| Crate | Pacote | Usa do workspace | Dependências externas |
| --- | --- | --- | --- |
| `agent` | `sagyou-agent` | core, store, sync | — |
| `app` | `sagyou-app` | agent, core, remote, store, sync | — |
| `archcheck` | `archcheck` | — | syn, toml |
| `bindings` | `sagyou-bindings` | agent, core, remote, store, sync | — |
| `core` | `sagyou-core` | — | ryu-js, serde_json |
| `remote` | `sagyou-remote` | core, store, sync | — |
| `store` | `sagyou-store` | core | — |
| `sync` | `sagyou-sync` | core | flate2, serde, serde_json, sha2, thiserror |

## Módulos

Cada módulo e os módulos do workspace que ele usa.

### `agent`

- `agent`

### `app`

- `app`

### `archcheck`

- `archcheck` → `archcheck::mapa`, `archcheck::modelo`, `archcheck::regra`, `archcheck::sagyou`
- `archcheck::mapa` → `archcheck::modelo`
- `archcheck::modelo`
- `archcheck::regra` → `archcheck::modelo`
- `archcheck::sagyou` → `archcheck::regra`

### `bindings`

- `bindings`

### `core`

- `core` → `core::js`, `core::money_text`
- `core::js`
- `core::money_text` → `core::js`

### `remote`

- `remote`

### `store`

- `store`

### `sync`

- `sync` → `sync::domain::conflito`, `sync::domain::lote`, `sync::domain::registros`, `sync::domain::versoes`, `sync::error`
- `sync::domain`
- `sync::domain::conflito` → `sync::domain::lote`, `sync::domain::registros`, `sync::domain::versoes`
- `sync::domain::lote` → `core`, `sync::domain::registros`, `sync::error`
- `sync::domain::registros` → `sync::domain::registros::canonico`, `sync::domain::registros::extracao`, `sync::domain::registros::tipos`
- `sync::domain::registros::canonico` → `core`, `sync::domain::registros::tipos`
- `sync::domain::registros::extracao` → `core`, `core::money_text`, `sync::domain::registros::canonico`, `sync::domain::registros::tipos`
- `sync::domain::registros::tipos`
- `sync::domain::versoes` → `sync::domain::versoes::hlc`, `sync::domain::versoes::plano`
- `sync::domain::versoes::hlc` → `core`
- `sync::domain::versoes::plano` → `sync::domain::registros`, `sync::domain::versoes::hlc`
- `sync::error`
