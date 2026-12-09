# Rust 0 — Arquitetura e padrões do código Rust

Status: approved by Luis on 2026-12-09
Branch: feature/rust-arquitetura

Task "Rust 0" da sprint "Migração para Rust — desktop (GPUI)" (id `4d856ed1`). Esta spec define **como o código Rust é organizado**. Ela não migra nada, não mede nada e não escolhe o primeiro módulo (isso é a Rust 0b). O plano geral (estratégia, ordem, regras) vive nas tasks da sprint.

## Por quê
Hoje o plano de Rust tem a lista de crates e a stack, mas nenhum padrão: sem a direção das dependências, a forma de injetar efeitos, o padrão de erro, a fronteira da ponte e o dono do estado, cada crate nasce de um jeito e a UI em GPUI acaba com regra de domínio própria. É o que o TypeScript evitou com o `@sagyou/core` e as deps injetadas (`createSyncEngine`). A spec fixa isso antes da Rust 1 (workspace e CI).

## Objetivos
- Fixar camadas e a direção das dependências entre os crates.
- Fixar o padrão de efeitos (relógio, rede, cofre, log, disco) por traits, equivalente ao `deps` injetado do TypeScript.
- Fixar a separação interna dos crates (domínio, ports, adapters), a política de uso de funções e onde se aplica DDD (finanças, sync, acesso remoto/agente).
- Fixar o padrão de erros, o modelo async, a fronteira da ponte `napi-rs` e o dono do estado na UI em GPUI.
- Fixar a convenção de paridade com o TypeScript, de testes, de dependências e de versão.
- Listar o que fica em aberto para as specs de cada crate.

## Fora do escopo
- Medir o estado atual (Rust 0b) e escolher o primeiro módulo a migrar.
- Criar workspace, crates ou CI (Rust 1), a ponte (Rust 1b) ou qualquer código.
- O app mobile: segue no `@sagyou/core` em TypeScript. Mobile nativo (UniFFI) é pergunta aberta, fora da sprint.
- Mudar qualquer formato de dados, texto de tela ou comportamento visível.

## Decisões (de Luis)
Já decididas nas tasks (2026-11-11), só registradas aqui:
- O motor em Rust entra **antes** da UI, dentro do Electron atual por `napi-rs`, um módulo por vez, com o TypeScript como reserva e interruptor por módulo. A UI em GPUI vem depois e reaproveita os crates.
- Só desktop.
- Nada muda nos dados: `kanban.db`, backup v7, `userData`, `appId`/`productName`. `sync-vectors.json` fica intocável e o Rust passa nele byte a byte.
- Dinheiro nunca em float. Testes só no CI (`cargo check` local é aceitável).

## Decisões do construtor (o agente decidiu; o humano pode mudar)

### 1. Camadas e dependências
```
core            puro, síncrono, sem I/O
  ▲
store   sync    efeitos por traits; store = SQLite, sync = protocolo e motor
  ▲      ▲
agent   remote  processos, rede, segurança; usam store e sync
  ▲      ▲
bindings  app   cascas finas: napi-rs (Electron) e GPUI (UI)
```
- A seta só vai para cima: um crate depende dos de baixo, nunca dos de cima nem de um irmão da mesma camada (`agent` e `remote` não se conhecem; `store` e `sync` também não — o que for comum desce para `core`).
- `core` depende só de `serde`, do decimal e de cripto pura. Sem `tokio`, `rusqlite`, `reqwest`, relógio global, `unsafe`, sistema de arquivos ou `println!`.
- `bindings` e `app` não têm regra de domínio: convertem tipos e chamam. Uma regra que apareça aí é bug de arquitetura.
- Um teste de arquitetura no CI (`cargo metadata` + lista permitida de dependências por crate) falha se uma seta descer. Equivale ao `no-node.test.ts` do core TypeScript. **Sem lista de exceções e sem violações congeladas**: uma exceção só existe com o motivo e o prazo de remoção escritos ao lado da regra.
- **Cada regra é provada nos dois sentidos** (prática da API da Murasaki, onde a primeira versão de uma regra passava sempre por erro de lógica): além de passar no código real, ela precisa **falhar** em crates de fixture em `tests/archfixture/`, que a violam de propósito. Mudou a regra, muda a fixture.
- **O `core` é o núcleo comum** (o `shared` da Murasaki): ele não depende de nenhum crate do workspace, e é onde ficam os tipos e as portas que mais de um contexto usa. Esse limite é o que o impede de virar um depósito; não existe crate `common` nem `utils`.
- **Como um contexto precisa de outro** (tabela da Murasaki, adaptada):

  | Preciso de… | Uso |
  | --- | --- |
  | saber quem chama (aparelho, controlador, run) | um tipo de identidade do `core`, nunca o crate que o autentica |
  | avisar que algo aconteceu | um evento do `core`, devolvido como valor pela função de domínio e entregue pelo caso de uso |
  | uma resposta agora sobre dado de outro contexto | uma porta (trait) no `core` que o dono implementa |
  | dado de outro contexto no meu agregado | só o id dele |

- **Grafo gerado do código:** o mapa de dependências entre crates e a lista de portas e eventos do `core` vão para `docs/` gerados a partir de `cargo metadata` e do código; um teste falha se o arquivo commitado estiver defasado. Ninguém desenha isso à mão.

### 2. Efeitos por traits (equivalente ao `deps` do TypeScript)
- Todo efeito entra por uma trait pequena definida no crate que a usa: `Clock`, `Http`, `SecretVault` (DPAPI, Keychain, Secret Service), `Logger`, `Fs` quando preciso. O código de produção recebe a implementação real; o teste recebe um fake (como o Worker em memória do `sync-server`).
- Nenhum crate abaixo de `bindings`/`app` lê o relógio, o ambiente, o disco ou a rede por conta própria. `now` é parâmetro.
- Injeção por genérico ou `Arc<dyn Trait>` conforme o caso; sem estado global mutável e sem singleton.

### 2b. Módulos e fronteiras (ports and adapters)
- Cada crate de motor (`store`, `sync`, `agent`, `remote`) tem três pastas: `domain/` (tipos e regras puras, sem trait de efeito), `ports/` (as traits do item 2, definidas **pelo domínio/aplicação**, nunca pelo adapter; as que mais de um crate usa ficam no `core`, conforme a tabela do item 1) e `adapters/` (as implementações reais: `rusqlite`, `reqwest`, DPAPI/Keychain/Secret Service, PTY, git). `domain/` não importa `adapters/`.
- Camada de aplicação (casos de uso, como "aplicar um lote recebido" ou "autorizar um celular") orquestra domínio e ports. É a única que chama ports.
- **Composition root:** só `bindings` e `app` montam os adapters reais e os entregam aos casos de uso. Os testes montam fakes no lugar.
- Cada crate expõe uma API pequena em `lib.rs`; tudo o mais é `pub(crate)`. O que um crate de cima precisa e não está na API é sinal de que o limite está errado, não motivo para abrir um `pub`.

### 2c. Política de uso de funções
- **Domínio é função pura:** recebe os dados e `now`, devolve o novo estado ou um erro tipado (como o `finance-actions` do TypeScript). Sem I/O, sem relógio, sem mutação escondida.
- **Quem chama quem:** casos de uso chamam domínio e ports; domínio nunca chama port; adapter nunca chama caso de uso.
- **Regra nova de dinheiro, sync ou segurança** entra no `domain/` do crate dono, com teste de paridade, nunca na casca nem no adapter (mesma regra do TypeScript: "nova regra de dinheiro vai no core").
- Sem estado global mutável, sem singleton e sem `unwrap`/`expect` fora de testes. Funções de domínio ficam pequenas e sem efeito colateral; o que precisa de efeito sobe para o caso de uso.
- O CI confere o possível por lint e teste de arquitetura (item 1): dependências entre crates, `domain/` sem `use` de `adapters/` e de crates de I/O.

### 2c2. Regra escrita uma vez, e o build falha se alguém a copiar
Uma regra que várias rotas, ferramentas ou telas usam vive numa só função de domínio (uma política); quem precisa dela pergunta à política e nunca copia a condição. O `clippy.toml` do workspace (`disallowed-methods`, `disallowed-types`) e testes de arquitetura fazem o build falhar quando:
- `SystemTime::now`, `Instant::now` ou o relógio de uma crate de datas é chamado em `core`, `store` ou `sync` (o relógio entra por `Clock`);
- `f64`/`f32` aparece num tipo de dinheiro, ou uma conta de dinheiro não passa pelo tipo decimal;
- `println!`, `eprintln!` ou `dbg!` é usado fora das cascas (log só pelo `Logger`);
- um conjunto classificado (as ferramentas do `MCP_APPROVAL_REQUIRED`, os motivos de recusa do controle remoto, os 11 códigos de push) é um `match` **exaustivo** sobre um enum, para o compilador obrigar a classificar o item novo; nada de comparar por string.
Exemplos hoje no TypeScript: `PlanPolicy` e o `NoPlanStringComparisonTest` da Murasaki; no Sagyou, o teste que pina `MCP_APPROVAL_REQUIRED`.

### 2c3. Eventos, entrega e timeouts
- Dentro de um processo, efeito entre contextos viaja como **evento** devolvido pela função de domínio (valor), entregue pelo caso de uso; nada de callback global nem de um contexto chamar o outro.
- Onde a entrega precisa sobreviver a uma queda (hoje `sync_pending`, os nonces do inbox remoto), o consumidor é **idempotente** (chave estável por consumidor, que não é renomeada depois de publicada), a entrega é **pelo menos uma vez**, a retentativa tem espera crescente, o que esgotou as tentativas fica visível e nunca é apagado em silêncio.
- Todo adapter de rede ou de processo tem **timeout** explícito, menor que qualquer lease ou prazo que o envolva.

### 2d. DDD só onde as regras são densas
DDD tático (agregados, invariantes, linguagem do domínio em pt-BR) em **três contextos**, onde as regras já existem como funções puras no TypeScript e quebrar uma delas corrompe dado:
- **Finanças:** perfil, tabela, lançamento, dívida, meta, compra e rendimento. Invariantes: perfis nunca se misturam; moedas nunca somam fora do Consolidado; baixa de dívida cria a despesa com `debtId` na mesma tabela; dinheiro em decimal.
- **Sync:** registro versionado, HLC, hash canônico, conflito. Invariantes: o hash cobre uma lista fixa de campos por tipo; `decideIncoming` decide a vitória e guarda o perdedor; `engine.resolve` sempre envia uma nova versão.
- **Acesso remoto e agente:** envelope assinado com janela de validade, nonce, aprovação (cartão com prazo), suspensão após 5 recusas, credencial por sessão. Invariantes: falhar fechado; segredo nunca em log.

Cada contexto tem um agregado raiz que protege seus invariantes e só se altera por funções de domínio; um agregado não guarda referência a outro, só o id. **Repositório** é um port (trait) do contexto, implementado por um adapter em `store`.

Tarefas, hábitos, metas pessoais, notas, arquivos, memória e planejamento são CRUD simples: módulos de funções puras e tipos, **sem** agregado, repositório nem camadas extras. Se um deles ganhar regra densa, entra aqui por uma spec.

### 3. Erros
- Cada crate tem um enum de erro com `thiserror`. Sem `unwrap`/`expect` fora de testes (lint `clippy::unwrap_used` no CI) e sem `anyhow` em crate de biblioteca.
- Erros de regra de negócio são tipados e estáveis, como o `ActionError` do `finance-actions`; o texto pt-BR continua sendo responsabilidade da camada de cima, nunca do `core`.
- Na ponte, o erro cruza como objeto `{ code, message? }` com `code` estável; nunca vira uma exceção opaca. Um segredo (chave, token, senha) nunca entra em mensagem de erro nem em log.
- **Log:** `tracing` pelo port `Logger`, com spans por run, sessão e aparelho para correlacionar as linhas. Diz o que falhou por **id e tipo do erro, nunca por conteúdo**: sem texto de tarefa ou nota, valor de dinheiro, prompt, token ou mensagem de erro que possa citar isso (mesma regra do log atual do desktop, `scrubSecrets` e chaves proibidas).

### 4. Async
- `core` e `store` são síncronos. `tokio` só em `sync`, `agent` e `remote`, que precisam de rede, processos e timers.
- Nenhuma função síncrona de `store` é chamada em thread de UI sem `spawn_blocking` (ou equivalente) na casca.

### 5. Fronteira da ponte `napi-rs` (Rust 1b)
- Poucas chamadas grandes: "aplicar este lote", "montar esta busca". Entrada e saída em JSON (serde) ou bytes; nunca milhares de chamadas pequenas.
- A ponte só carrega no main; o renderer nunca carrega código nativo.
- **Contrato golden:** a lista das funções exportadas pela ponte (nome e forma de entrada/saída) e a lista dos canais IPC ficam em arquivos commitados (como o `routes.txt` da Murasaki); um teste falha se mudarem sem o arquivo mudar junto.
- Cada módulo migrado tem um interruptor (variável ou preferência de desenvolvimento) que volta para a implementação TypeScript sem recompilar. Os dois caminhos passam nos mesmos testes de paridade.
- Os tipos que cruzam a ponte vêm dos mesmos `struct` do `core` (serde, mesmos nomes de campo do JSON de hoje); um teste compara com um JSON gerado pelo TypeScript.

### 6. Estado na UI em GPUI (Rust 8 em diante)
- O SQLite (via `store`) é a única fonte de verdade. A UI mantém só estado de tela (seleção, filtro, foco) e uma cópia de leitura derivada; não existe uma segunda store paralela com regras próprias.
- Toda escrita é uma função do `core` (`finance-actions` e similares) chamada pela UI; a UI mostra o erro tipado traduzido para pt-BR.
- Textos pt-BR, paleta e regras de `UI_DESIGN.md` iguais às atuais.

### 7. Paridade com o TypeScript
- Todo comportamento portado tem fixtures JSON geradas pelo TypeScript em `crates/<crate>/tests/fixtures/` (entradas e saídas esperadas); o `cargo test` roda os casos.
- Fixtures que já existem (`sync-vectors.json`, `memory-page-vectors.json`, `memory-similar-vectors.json`) são usadas como estão. Nunca se regenera um vetor para o teste passar.
- Enquanto o celular usa o `@sagyou/core` em TypeScript, o TypeScript continua sendo a referência de comportamento: Rust e TS precisam concordar, e quem muda a regra muda os dois.

### 8. Testes, dependências e versão
- **Requisitos de saída da Rust 1** (antes de qualquer código de domínio): teste de arquitetura com as fixtures que violam (item 1), `clippy.toml` com os métodos e tipos proibidos (2c2), grafo gerado conferido (item 1) e o job de release dependendo de `fmt`, `clippy`, `test` e do teste de arquitetura.
- Toda ferramenta MCP, canal IPC ou comando remoto portado traz um teste de recusa que prova que, negado, **nada foi gravado**.
- Refatoração estrutural e mudança de comportamento não vão no mesmo PR: o port não muda comportamento, e qualquer correção achada sai em PR à parte.
- Testes só no CI (Windows e Linux); `cargo check` local é aceitável. `cargo fmt --check` e `cargo clippy -D warnings` bloqueiam.
- Dependências novas passam por `cargo deny`/`cargo audit`. Nada de segredo em `Cargo.toml`, `.cargo/config` ou fixtures (mesmo cuidado do `firmware-secrets.test.ts`, o repositório é público). GPUI e `gpui-component` fixados por revisão do git.
- `rust-toolchain.toml` em Rust estável. Cada crate herda a versão do workspace; a versão do app segue o SemVer do desktop de `docs/workflow.md`.

## Comportamento
Sem mudança de comportamento: esta spec não altera nada que o usuário veja, nem o desktop, nem o celular.

## Dados
Sem mudança de dados. Os crates leem e escrevem os mesmos formatos de hoje; qualquer mudança de formato precisa de uma spec própria e da skill `sagyou-migration`.

## Telas
Sem tela nova. A UI em GPUI só nasce na Rust 8 e segue `UI_DESIGN.md`.

## Perguntas em aberto
Deixadas para as specs de cada crate, não bloqueiam esta:
- MarkItDown: manter como recurso externo ou alternativa em Rust (Rust 11).
- `git2` ou `gix` (Rust 7).
- `rust_decimal` ou `bigdecimal` (Rust 2).
- Cofre do sistema: `keyring` ou implementação própria por plataforma (Rust 4).
