# Rust 1 — Workspace Cargo, CI e guardas de arquitetura

Status: approved by Luis on 2026-12-09
Branch: feature/rust-arquitetura

Task "Rust 1" da sprint "Migração para Rust — desktop (GPUI)" (id `4d856ed1`). Depende da spec Rust 0 (`2026-12-09-rust-arquitetura.md`, aprovada): esta spec **cumpre os requisitos de saída da Rust 0** (item 8) criando o esqueleto do workspace e o CI que impõe as regras. Nenhum código de domínio entra aqui.

## Por quê
A Rust 0 fixou camadas, direção de dependências e regras de estilo, mas regra só em prosa não protege nada: a API da Murasaki teve 9 ciclos e 419 imports cruzados até as regras virarem teste. Antes de qualquer porta de código, o repositório precisa de um workspace Rust que compile em Windows e Linux, de um CI que bloqueie o que a spec proíbe e de testes que provem que cada regra realmente falha quando violada.

## Objetivos
- Criar o workspace Cargo ao lado do monorepo npm, sem tocar nos workspaces atuais.
- Criar os 7 crates como esqueletos vazios, com a direção de dependências já imposta.
- Fixar toolchain, formatação, lints e política de dependências.
- Criar o CI (`fmt`, `clippy`, `test`, `deny`) em Windows e Linux, com ações fixadas por SHA.
- Criar o teste de arquitetura com fixtures que violam cada regra (Rust 0, item 1) e o grafo gerado conferido.
- Garantir que nenhum segredo entre pelo Cargo (repositório público).

## Fora do escopo
- Qualquer código de domínio, tipos do `@sagyou/core` ou fixtures de paridade (Rust 2 em diante).
- `napi-rs` e o carregamento no Electron (Rust 1b), GPUI e `gpui-component` (Rust 8), `rusqlite`, `tokio`, `reqwest` e as demais dependências de motor: cada uma entra na spec do crate que a usa.
- Empacotamento, instalador, macOS no CI e atualização (Rust 13).
- Medição (Rust 0b) e escolha do primeiro módulo.
- Mudar o `package.json`, o `electron-builder` ou qualquer comportamento do desktop e do celular.

## Decisões (de Luis)
Já decididas na task Rust 1 e na spec Rust 0:
- Workspace Rust ao lado do monorepo npm, crates `core`, `store`, `sync`, `agent`, `remote`, `bindings`, `app`.
- `rust-toolchain.toml`, `rustfmt.toml` e clippy com `-D warnings`.
- CI no GitHub Actions: `fmt --check`, `clippy`, `test`, em Windows e Linux, com cache do cargo e ações fixadas por SHA como o resto do repositório; `cargo deny` para as dependências.
- Testes só no CI (`cargo check` local é aceitável).
- O repositório é público: nada de segredo em Cargo.

## Decisões do construtor (o agente decidiu; o humano pode mudar)

### 1. Layout
```
Cargo.toml              workspace (members = ["crates/*"]), versão e lints compartilhados
Cargo.lock              versionado (há binários: bindings e app)
rust-toolchain.toml     versão estável fixa (não "stable"), com rustfmt e clippy
rustfmt.toml  clippy.toml  deny.toml
crates/
  core/  store/  sync/  agent/  remote/  bindings/  app/    sete crates de produto
  archcheck/            ferramenta de teste de arquitetura (publish = false, fora dos sete)
  README.md             aponta para a spec Rust 0 e mostra o desenho das camadas
```
- A raiz do Cargo fica na raiz do repositório e `crates/` não casa com os globs do npm (`apps/*`, `packages/*`, `sync-server`), então os dois sistemas não se enxergam. `firmware/esp32` continua fora (PlatformIO).
- `.gitignore` ganha `target/` e `*.node`. `.prettierignore` e o `ignores` do ESLint ganham `target/` e `crates/` (arquivos `.rs` não passam por Prettier/ESLint, mas o `target/` é enorme).

### 2. Os sete crates (esqueletos)
- Cada um tem só `Cargo.toml` e `src/lib.rs` (`bindings` e `app` também ficam `lib` por ora), com um comentário `//!` que diz a responsabilidade, o que pode importar e o que não pode (resumo do item 1 da Rust 0), e **zero dependências externas**. Não há código além disso.
- Dependências entre crates declaradas já, conforme as camadas da Rust 0: `store` e `sync` → `core`; `agent` e `remote` → `core`, `store`, `sync`; `bindings` e `app` → todos os de baixo. Os demais pares não têm aresta.
- `[workspace.package]`: `version = "0.0.0"`, `edition = "2024"`, `publish = false`, `license` igual ao do repositório. A versão dos apps segue o SemVer de `docs/workflow.md` e não muda aqui.
- `bindings` e `app` não puxam `napi` nem GPUI ainda: entram nas specs da Rust 1b e da Rust 8.

### 3. Toolchain, formatação e lints
- `rust-toolchain.toml` fixa a **versão estável corrente no dia da implementação** (número exato, não `stable`), com os componentes `rustfmt` e `clippy`. Atualizá-la é um PR próprio.
- `rustfmt.toml` mínimo (largura e estilo de importação). O CI roda `cargo fmt --all --check`.
- `[workspace.lints]` (herdado por todos os crates):
  - `rust`: `unsafe_code = "forbid"` (o `bindings` poderá relaxar para `deny` com motivo, na Rust 1b, porque o `napi` gera `unsafe`).
  - `clippy`: `unwrap_used`, `expect_used`, `print_stdout`, `print_stderr`, `dbg_macro`, `todo`, `unimplemented` em `deny`.
- `clippy.toml` na raiz: `allow-unwrap-in-tests = true`, `allow-expect-in-tests = true` e `disallowed-methods` para `std::time::SystemTime::now` e `std::time::Instant::now` (o relógio entra por `Clock`). Uma crate de datas (`chrono`, `time`) entra na lista no mesmo PR que a adiciona. O adapter do relógio real, nas cascas, usa `#[allow(clippy::disallowed_methods, reason = "…")]`.
- No `core`, `clippy::float_arithmetic` em `deny` nos módulos de dinheiro quando existirem (Rust 2); `f32`/`f64` não podem ser proibidos por `disallowed-types` (são primitivos), então o `archcheck` varre o código (item 5).
- CI roda `cargo clippy --workspace --all-targets --locked -- -D warnings`.

### 4. Dependências (`cargo deny`)
- `deny.toml` com `advisories`, `bans`, `licenses` e `sources` (o `cargo audit` fica dispensado: o `deny` já consulta o banco RustSec; um só item a manter).
- `licenses`: lista de permitidas (MIT, Apache-2.0, BSD-2/3-Clause, ISC, Unicode-3.0 e semelhantes) coerente com `THIRD-PARTY-LICENSES.md`; GPL/AGPL/LGPL negadas até decisão explícita. Adicionar uma licença à lista é decisão registrada no PR.
- `sources`: só `crates.io`. Dependência por git (GPUI, na Rust 8) entra com `allow-git` específico e `rev` fixo, nunca por branch.
- `bans`: `multiple-versions = "warn"`; `wildcards = "deny"`. Versões declaradas em `[workspace.dependencies]` (um lugar só), com `--locked` em todo comando do CI.

### 5. Teste de arquitetura (`crates/archcheck`)
- Uma biblioteca de teste (`publish = false`) com uma **função pura** `check(&Metadata, &Regras) -> Vec<Violação>`, lida do `cargo metadata`, e as regras em `crates/archcheck/regras.toml` (arestas permitidas por crate, dependências proibidas no `core`: `tokio`, `rusqlite`, `reqwest`, `napi`, `gpui` e afins).
- Regras do Rust 1: (a) só as arestas permitidas existem (a seta nunca desce, sem arestas entre irmãos); (b) o `core` não depende de nenhum crate do workspace nem de crate de I/O; (c) nenhum crate fora de `bindings`/`app` depende de `napi`/`gpui`; (d) varredura de texto nos `.rs`: `println!`/`eprintln!`/`dbg!` só nas cascas, e `f32`/`f64` não aparecem nos módulos de dinheiro (lista de módulos em `regras.toml`, vazia até a Rust 2); (e) quando existirem as pastas, `domain/` não faz `use` de `adapters/`.
- **Cada regra é provada nos dois sentidos** (Rust 0, item 1): `crates/archcheck/tests/archfixture/` guarda um `cargo metadata` simulado e árvores de `.rs` mínimas que violam cada regra de propósito; o teste exige que cada fixture falhe com a violação esperada e que o workspace real passe. Mudou uma regra, muda a fixture.
- **Grafo gerado:** `archcheck` gera `docs/rust-crates.md` (crates, arestas, portas e eventos do `core` quando houver) e um teste falha se o arquivo commitado estiver diferente do gerado; regenerar é o comando documentado `cargo run -p archcheck -- gerar`.
- Sem lista de exceções: uma exceção só existe em `regras.toml` com `motivo` e `remover_em`.

### 6. CI (`.github/workflows/rust.yml`)
- Dispara em `pull_request` e em `push` na `main`, filtrado por `paths`: `crates/**`, `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml`, `rustfmt.toml`, `clippy.toml`, `deny.toml`, `docs/rust-crates.md` e o próprio workflow. PR só de outra área não paga o custo do Rust.
- `permissions: contents: read`, `concurrency` com cancelamento, como o `quality.yml`.
- Jobs: `fmt` (Linux); `clippy` e `test` (matriz `ubuntu-latest` e `windows-latest`, `--locked`); `deny` (Linux; `cargo deny check advisories bans licenses sources`). O teste de arquitetura roda dentro do `cargo test`.
- Toolchain pelo `rustup` do próprio runner (`rustup show` lê o `rust-toolchain.toml`), sem ação de terceiros. Cache do `~/.cargo` e do `target/` com `actions/cache`, chave por SO, `Cargo.lock` e versão do toolchain. O `deny` usa `EmbarkStudios/cargo-deny-action`.
- **Todas as ações fixadas por SHA de 40 caracteres, com o comentário da versão**, como em `quality.yml`; os SHAs são resolvidos na hora da implementação (`gh api repos/<dono>/<repo>/git/ref/tags/<versão>`), nunca de memória.
- Os requisitos de saída da Rust 0 que dependem de release (o job de release depender de `fmt`, `clippy`, `test` e do teste de arquitetura) ficam registrados para a Rust 13; hoje não existe release do Rust.

### 7. Segredos
- Um teste Vitest ao lado do `firmware-secrets.test.ts` (`sync-server/src/__tests__/cargo-secrets.test.ts`, mesma técnica de `git ls-files`) falha se estiver versionado: `target/`, `*.node`, `.cargo/credentials*`, um `.cargo/config*` ou `Cargo.toml` com `token`, `password`, `registry` com credencial ou uma chave de 64 hex (a exceção é a chave pública de teste `00 01 … 1f`, já usada em `test/vectors.h`).
- `.gitignore` cobre `target/`, `*.node` e `.cargo/credentials*`.

### 8. Como se verifica
- Testes só no CI; localmente, `cargo check --workspace` é aceitável.
- Pronto quando, num PR de teste: `fmt`, `clippy`, `test` (Windows e Linux) e `deny` ficam verdes no workspace vazio; uma violação plantada de propósito (uma aresta proibida, um `println!` no `core`) derruba o CI; o teste de segredos passa no `npm test`.

## Comportamento
Sem mudança de comportamento para o usuário: o desktop e o celular não mudam e a versão dos apps não sobe.

## Dados
Sem mudança de dados. Nada lê nem grava `kanban.db`, backup ou `userData`.

## Telas
Sem tela.

## Perguntas em aberto
Nenhuma que bloqueie. O número exato da versão estável do Rust e os SHAs das ações são resolvidos na implementação, não decididos aqui.
