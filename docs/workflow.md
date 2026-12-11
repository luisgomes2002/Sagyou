# Fluxo de trabalho (agentic SDLC)

Fonte da verdade do fluxo. `CLAUDE.md`, `GUIDE.md` e `README.md` só resumem e apontam para cá.

Toda mudança passa pelos mesmos estágios, seja qual for a ferramenta. Os estágios passam o trabalho adiante por **arquivos no repositório**, não pela memória do chat: qualquer pessoa ou agente retoma de onde o anterior parou.

| Estágio    | Saída                                         | Portão antes do próximo                        | Skill (Claude Code)    |
| ---------- | --------------------------------------------- | ---------------------------------------------- | ---------------------- |
| 1. Spec    | `docs/specs/AAAA-MM-DD-<slug>.md`             | **um humano aprova**                           | `/sagyou-spec`         |
| 2. Plano   | `docs/plans/AAAA-MM-DD-<slug>.md`             | **um humano aprova**                           | `/sagyou-plan`         |
| 3. Build   | commits em `feature/<slug>`                   | typecheck + testes verdes por task             | `/sagyou-build`        |
| 4. Review  | achados corrigidos                            | nenhum Critical/Important aberto               | `/sagyou-review`       |
| 5. PR      | pull request para `develop`                   | **um humano faz o merge**                      | `/sagyou-pr`           |
| 6. Release | PR `develop → main`; o CI cria tag e rascunho | **um humano** faz o merge e publica o rascunho | nenhuma (agente nunca) |

Caminhos menores:

- **Hotfix** (`hotfix/<slug>`): só para bug urgente que não pode esperar o que já está na `develop`. Sai de `origin/main`, o PR vai para a `main` com a correção, o teste de regressão e o PATCH do app afetado; o merge lança a versão (veja Versão dos apps). Depois, um PR `main → develop` traz a correção de volta (num conflito de versão, fica a maior).
- **Bug** (`fix/<slug>`, `/sagyou-fix`): sem spec nem plano. Reproduz, escreve o teste que falha por causa do bug, acha a causa raiz, corrige, e segue para os estágios 4-5. Se a correção exige mudar schema persistido ou criar tela, é feature: volta ao estágio 1.
- **Chore** (`chore/<slug>`: docs, config, dependência já aprovada): direto para os estágios 4-5.
- **Mudança trivial** (typo, uma linha sem efeito em dados): pode pular spec e plano, mas não o review nem o PR.

## Portões

- Spec e plano nascem com `Status: draft`. Viram `Status: approved by <nome> on <AAAA-MM-DD>` só depois de a pessoa dizer sim. O agente só escreve essa linha se o humano aprovou na conversa; **nunca aprova o próprio trabalho**.
- **O merge precisa da aprovação do dono do repositório.** O agente abre o PR, pede a revisão e espera. Agentes nunca fazem merge.
- **Urgência não pula portão.** "Preciso disso agora" significa: pedir aprovação rápida, cortar o escopo. Não significa construir sem spec e plano aprovados.
- Fique dentro do plano aprovado. Surgiu algo novo e necessário no meio do build: pare, atualize o plano (volta a `draft`) e peça aprovação de novo.
- Antes de começar, veja o trabalho em andamento (`/sagyou-status`, ou `git fetch && git branch -a` e `gh pr list`). Não construa o que outro já está construindo; se depende, parta da branch dele.
- **Mudanças que tocam dados persistidos** (schema SQLite, backup, normalização, `userData`) exigem, na spec, a seção "Dados" e o aviso `⚠️ Breaking schema change — existing data may be affected.` quando for o caso (veja `CLAUDE.md` → Data / Schema safety).

## Git

- Duas branches longas: **`develop`** (a padrão do repositório, onde entra o dia a dia) e **`main`** (o que foi lançado). Nunca commite direto em nenhuma das duas, nunca faça force-push.
- Uma branch por história ou tarefa, saída de `origin/develop`: `feature/<slug>`, `fix/<slug>`, `chore/<slug>`, com PR para a `develop`. Exceções que usam `origin/main`: `hotfix/<slug>` (PR para a `main`) e o PR de release.
- **PR de release:** sempre `develop → main` (head `develop`), com merge por **Create a merge commit**, nunca squash nem rebase (squash faz as duas branches divergirem a cada release). A versão sobe antes, num PR `chore/release-<versões>` para a `develop`.
- Conventional Commits curtos e com escopo: `feat(board): add poster grid`, `fix(backup): reject traversal ids`.
- Agentes fazem commit e push **na branch da feature** quando o desenvolvedor pediu para construir ou entregar ("sobe", "abre o PR", `/sagyou-build`, `/sagyou-pr`). Fora isso, listam os arquivos e propõem a mensagem.
- Não misture trabalho alheio no commit: se a árvore tem mudanças que não são suas, não as toque. Pergunte, ou trabalhe num `git worktree` separado.
- Não pule hooks (`--no-verify`) nem assinatura.

## Versão dos apps (SemVer)

Cada app tem a própria versão `MAJOR.MINOR.PATCH`. Os PRs para a `develop` **não** mexem em versão: ela sobe uma vez por release, no PR `chore/release-<versões>` para a `develop` que antecede o PR `develop → main`, para cada app que mudou desde a última tag dele (doc, CI e testes não sobem nada). Um hotfix sobe o PATCH no próprio PR para a `main`.

- **PATCH** para correção; **MINOR** para feature ou mudança visível compatível; **MAJOR** para quebra (formato de dados sem migração, sync que não conversa com a versão anterior).
- **Desktop:** `apps/desktop/package.json` e `packages["apps/desktop"]` do `package-lock.json`. A tag é `vX.Y.Z`.
- **Celular:** `expo.version` do `apps/mobile/app.json`, `apps/mobile/package.json`, `packages["apps/mobile"]` do lock e `expo.android.versionCode = MAJOR×10000 + MINOR×100 + PATCH` (MINOR e PATCH < 100; o Android recusa instalar um `versionCode` menor). A tag é `mobile-vX.Y.Z`.
- Testes amarram os arquivos de cada app (`release-config.test.ts`, `app-config.test.ts`). O PR diz qual versão subiu e por quê.
- **Release automático** (`.github/workflows/auto-release.yml`, spec `docs/specs/2026-12-10-develop-e-release-automatico.md`): todo push na `main` roda `apps/desktop/scripts/release-detect.mjs`, que diz no resumo do run, por app, `Desktop 1.19.0: lançando v1.19.0.`, `… já tem a tag …: nada a lançar.` ou um erro (versão fora de `X.Y.Z`, ou menor que a última **publicada**: um erro em qualquer app não lança nada naquele merge). Para cada versão nova, ele chama `release.yml` / `mobile-apk.yml`, que buildam e só no fim criam a tag no commit do merge e o Release **rascunho**. Um build que falha não deixa tag; "Re-run failed jobs" tenta de novo (e refaz um rascunho cujo upload caiu no meio). O APK espera a aprovação do ambiente `mobile-release` no Actions.
- A publicação continua humana: confira os arquivos do rascunho, troque a linha "✍️ Antes de publicar" e publique. O Latest do GitHub fica para o desktop (o celular sai com `--latest=false`), mas nenhum dos dois depende dele.
- **Plano B:** com a cota do Actions esgotada, empurre a tag à mão (`git tag vX.Y.Z <commit da main> && git push origin vX.Y.Z`, ou `mobile-vX.Y.Z`): os workflows rodam por tag como antes. Para refazer um release automático que falhou, use **Re-run failed jobs**: no mesmo commit, ele refaz o rascunho (nunca um Release publicado). Uma tag que aponta para outro commit e não tem Release faz o job falhar sem lançar nada: confira quem a criou.
- ⚠️ **Tags de experimento sem Release:** `v2.0.0`…`v2.0.5` e `v3.4.1` existem no repositório. O desktop nunca deve usar essas versões: o resumo diria "já tem a tag" e nada seria lançado.
- **Descrição do Release:** os workflows geram as notas com `apps/desktop/scripts/release-notes.mjs`, que lista **só os PRs que mexeram no app daquela tag** (`apps/desktop/` ou `apps/mobile/`, mais `packages/core/`, que vale para os dois) desde a tag anterior do mesmo app; um Release do desktop não traz PRs só do celular, e vice-versa. Ele lê todos os merges do intervalo (os PRs chegam pela `develop`) e ignora o PR de release e o merge de volta (`from <owner>/develop` e `from <owner>/main`). ⚠️ **Antes de publicar**, troque a linha "✍️ Antes de publicar" do rascunho por um resumo, em linguagem de quem usa, do que muda nesta versão. Para (re)gerar à mão: `node apps/desktop/scripts/release-notes.mjs <tag> luisgomes2002/Sagyou [commit]` (o commit substitui a tag que ainda não existe).

## Onde os testes rodam

**Sempre no PC do Luis** (decisão permanente: os minutos do GitHub Actions acabaram e o CI não serve de prova). Antes do PR rodam aqui: `npm run typecheck`, `npm test` (todos os workspaces), `npm run lint`; os testes do firmware (`pio test -e native`, `windows/testes.ps1`) se a branch toca `firmware/`; e os do Rust (`cargo fmt --check`, `cargo clippy`, `cargo test`, `cargo deny check`) se toca `crates/` ou os vetores de sync. Quando existirem, E2E e smoke também.

- O relato e o PR trazem o veredito com as contagens (quantos passaram, quantos falharam). Se uma suíte não puder rodar aqui, diga qual e por quê; nunca omita.
- Nunca aponte teste ou app para os dados reais: o `kanban.db` e o `userData` do Luis, o Worker de produção, o MongoDB do Windows na porta 27017. Banco que um teste precise sobe num container descartável.
- **O PC é dividido com a Unity:** antes da suíte inteira, confira que não há um teste da Unity rodando (um `Unity.exe` com `-runTests` na linha de comando) e espere ele terminar. Durante a execução, acompanhe a RAM livre e pare o que você iniciou (pelo id do processo) se cair abaixo de ~1 GB.
- O CI continua nos workflows e se lê com `gh api` quando houver minutos, mas **não substitui** rodar no PC.

## Todo problema achado vira uma barreira

Vale para bug, achado de review, teste que falha ou fica instável, e falha do ambiente de teste, inclusive o que aparece no meio de outro trabalho e não é do diff. Antes de fechar, deixe algo que o pegaria de novo, ou diga no relato por que não dá:

- um teste que falha sem o conserto;
- quando o erro é um padrão que pode ser escrito de novo em outro lugar (e não uma linha só), a regra que pega o padrão: uma regra do ESLint, um teste que varre o código (como o `no-node.test.ts` do core ou o `a11y.test.tsx` do celular), uma regra do `archcheck` no Rust, ou um helper que torna o jeito certo o mais fácil.

**Teste que falha uma vez e passa sozinho é bug no teste ou no que ele usa.** Leia o erro, ache a causa (relógio, fuso, ordem, estado compartilhado, espera) e conserte, ou abra uma task no Sagyou com o que viu. Nunca resolva só rodando de novo. O PR conta o problema e a barreira.

## Toda ação que grava pode chegar repetida

Clique duplo ou Enter durante o clique, o agente que repete uma chamada MCP (o Codex desiste em 60 s e tenta de novo), o lote de sync recebido duas vezes, o pedido do celular reenviado pela rede, a notificação repetida, duas janelas ou dois aparelhos. A segunda vez não muda nada e responde como a primeira, e o efeito (lançamento, tempo do cronômetro, baixa de dívida, comando do PC) acontece uma vez só.

- **Renderer e celular:** o botão que grava manda um pedido por vez (`sagyou-ui` → "Ações que gravam rodam uma vez").
- **MCP, sync e controle remoto:** a idempotência vem de um id estável (o id do registro, o HLC, o nonce do envelope), nunca de "provavelmente não repete".
- **Um bug que vem de repetição deixa um teste que repete a ação** e falha no efeito duplicado (`sagyou-fix`).

## Cronômetro das tasks

Ao começar ou retomar um build ou um fix que tem task no Sagyou, ligue o cronômetro dela (MCP `start_task_timer`). Pare num portão (pergunta ao humano, PR aberto) ou quando a sessão parar. Ao concluir a task, conclua-a no Sagyou e ligue o da próxima.

## Definition of done

- `npm run typecheck` limpo, `npm test` passando, nenhum erro novo de `npm run lint`, **rodados no PC** (veja "Onde os testes rodam").
- Lógica nova tem teste escrito **antes**. Bug corrigido tem teste de regressão que falhava antes da correção.
- Mexeu em algo persistido: releia "Regras que quebram dados" no `GUIDE.md`.
- Mudou arquitetura: atualize `CLAUDE.md`, `GUIDE.md` e `README.md` no mesmo PR.
- O PR diz se muda formato de dados persistidos (e como o usuário existente é migrado).

## Disciplina de bug

**Sem correção sem causa raiz, e sem causa raiz sem evidência.**

1. Reproduza: passos exatos, esperado vs. obtido, se acontece sempre.
2. Reúna evidência: `git log --oneline -15`, o diff da área, logs, o console do DevTools.
3. Formule **uma** hipótese ("X é a causa porque <evidência>") e teste com a menor verificação possível, uma variável por vez. Se errou, nova hipótese a partir da nova evidência; não empilhe correções.
4. Escreva o teste que falha **por causa do bug**, na camada mais baixa que o mostra, e veja-o falhar. Corrija na origem, não onde o sintoma aparece. Veja passar e rode a suíte inteira.
5. **Três correções tentadas e ainda quebrado: pare.** O desenho provavelmente está errado; conte ao humano o que aprendeu em vez de tentar a quarta.
6. O PR traz uma seção "Causa raiz": causa, evidência e o teste que a prova.
7. Deixe a barreira (veja "Todo problema achado vira uma barreira"): o teste fica e, se o erro é um padrão, a regra que o pega.

## Skills e agentes

Usuários do Claude Code têm o fluxo automatizado por skills e subagentes em `.claude/`. Quem usa Codex/Cursor segue os mesmos estágios à mão; os arquivos são Markdown puro e servem como checklist.

Crie uma skill ou agente novo quando **um fluxo foi feito duas vezes do mesmo jeito** ou **o mesmo erro aconteceu duas vezes**. Mantenha curto, aponte para este arquivo em vez de repetir, e liste-o abaixo no mesmo PR.

**Skills:** `/sagyou-spec`, `/sagyou-plan`, `/sagyou-build`, `/sagyou-review`, `/sagyou-pr`, `/sagyou-fix` (os estágios acima), `sagyou-ui` (padrão visual, carregada sozinha ao mexer no renderer), `sagyou-migration` (mudança em SQLite, D1, arquivos de `userData` ou formato do backup) e `/sagyou-status` (o que está em andamento; rode antes de começar spec, plano, build ou fix).

**Agentes** (cada um com um papel só; revisores são somente leitura):

- `sagyou-plan-checker`: lê spec + plano como um construtor novo e devolve só perguntas.
- `sagyou-implementer`: implementa uma task do plano, teste primeiro.
- `sagyou-reviewer`: revisão da branch inteira (correção, segurança de dados, aderência a este fluxo).
- `sagyou-security-reviewer`: ataca a branch como executor com injeção de prompt, conteúdo web/memória malicioso, renderer comprometido ou processo local; roda quando o diff toca IPC, MCP, sessões de agente, arquivos, web ou logs.
- `sagyou-ui-reviewer`: confere telas alteradas contra o `UI_DESIGN.md`, acessibilidade, textos e estados; roda quando o diff toca o renderer.
- `sagyou-test-runner`: roda no PC lint, typecheck e as suítes (npm, firmware, Rust) e devolve um resumo curto das falhas.

## Permissões do Claude Code

`.claude/settings.json` (versionado) libera comandos de leitura e teste e **nega** o que o fluxo proíbe: force-push, `--no-verify`, ler `.env*`. Preferências pessoais ficam em `.claude/settings.local.json` (ignorado pelo git). Uma regra `deny` vence qualquer `allow`.
