# AGENTS.md

Ponto de entrada para **qualquer** agente de código (Claude Code, Codex, Cursor,
Copilot, Gemini, OpenCode…). Leia, nesta ordem:

1. **Este arquivo** — as regras de processo abaixo valem sempre.
2. **`GUIDE.md`** — stack, estrutura, comandos e as regras cuja quebra corrompe
   dados reais de usuários. Leia antes de mexer no código.
3. **`docs/workflow.md`** — o fluxo completo (estágios, portões, Git, bugs).
4. `CLAUDE.md` — fonte da verdade sobre arquitetura, em detalhe (sob demanda). O que
   passaria do limite de tamanho fica em `docs/claude/` (Rust, app mobile, sync e
   controle remoto do desktop), apontado pelo próprio `CLAUDE.md`.

O repositório é um monorepo (workspaces npm): o desktop fica em `apps/desktop/`, e os
caminhos de código citados nos documentos são relativos a essa pasta.

## Regras de processo (resumo; detalhe em `docs/workflow.md`)

- **Estágios:** spec (`docs/specs/`) → plano (`docs/plans/`) → build → review → PR.
  Feature nova começa pela spec; bug começa pela reprodução. Mudança trivial pode
  pular spec e plano, nunca review e PR.
- **Portões humanos:** um humano aprova a spec, o plano e o merge. Você **nunca
  aprova o próprio trabalho** (não escreva `Status: approved` sem o humano ter
  dito sim) e **nunca faz merge**. Urgência não pula portão: peça aprovação
  rápida ou corte o escopo. Surgiu algo fora do plano aprovado: pare e atualize o
  plano.
- **Git:** nunca commite na `main` nem na `develop`, nunca faça force-push nem
  `--no-verify`. Uma branch por tarefa, saída de `origin/develop` e com PR para a
  `develop`: `feature/<slug>`, `fix/<slug>`, `chore/<slug>`. Só `hotfix/<slug>`
  (bug urgente) sai de `origin/main` com PR para a `main`; o PR de release é
  sempre `develop → main`, com merge commit.
  Conventional Commits curtos (`feat(board): …`, `fix(backup): …`). Só commite e
  dê push quando o desenvolvedor pediu para entregar; senão liste os arquivos e
  proponha a mensagem. Não toque em mudanças que não são suas. Antes de começar:
  `git fetch && git branch -a` e `gh pr list`.
- **Bug:** sem correção sem causa raiz e evidência. Escreva primeiro o teste que
  falha por causa do bug. Três correções sem sucesso: pare e conte ao humano o
  que aprendeu.
- **Pronto significa:** `npm run typecheck` limpo, `npm test` passando, nenhum
  erro novo de `npm run lint`, teste escrito antes da lógica nova. Mudou
  arquitetura: atualize `CLAUDE.md`, `GUIDE.md` e `README.md` juntos.
- **Testes rodam no PC do Luis, nunca só no CI** (os minutos do Actions acabaram):
  npm, firmware e Rust conforme o que a branch toca, com o veredito (quantos
  passaram, quantos falharam); suíte que não pôde rodar é dita com o motivo.
  Nunca contra os dados reais (`kanban.db`, `userData`, Worker de produção). O PC
  é dividido com a Unity: espere um teste dela terminar e pare o que você iniciou
  se a RAM livre cair abaixo de ~1 GB.
- **Todo problema achado vira barreira:** um teste que falha sem o conserto e,
  se o erro é um padrão, a regra que o pega (ESLint, teste que varre o código,
  `archcheck`). Teste instável não se resolve rodando de novo: ache a causa ou
  abra uma task.
- **Toda ação que grava pode chegar repetida** (clique duplo, agente que repete a
  chamada MCP, lote de sync reenviado, pedido do celular repetido): a segunda vez
  não muda nada. Bug de repetição deixa um teste que repete a ação.
- **Cronômetro:** build ou fix com task no Sagyou liga o cronômetro dela e para
  no portão.
- **Dados persistidos:** há dados reais de usuários. Nunca remova nem renomeie
  campos sem migração; avise `⚠️ Breaking schema change — existing data may be
  affected.` (regras completas no `GUIDE.md`).
- **Versão:** PRs para a `develop` não mexem em versão. Ela sobe uma vez por
  release, num PR `chore/release-<versões>` para a `develop` (ou no hotfix), em
  SemVer por app (desktop: `package.json` + lock; celular: `app.json`,
  `package.json`, lock e `versionCode`). Quando a versão nova chega na `main`, o
  `auto-release.yml` cria a tag e o Release **rascunho**; um humano publica.
- **PR:** use `.github/pull_request_template.md` (Summary, dados persistidos,
  testes, causa raiz, decisões).

No Claude Code, cada estágio tem uma skill (`/sagyou-spec`, `/sagyou-plan`,
`/sagyou-build`, `/sagyou-review`, `/sagyou-pr`, `/sagyou-fix`), skills de apoio
(`/sagyou-status`, `sagyou-ui`, `sagyou-migration`) e há subagentes em
`.claude/agents/`. Nas outras ferramentas, siga os mesmos estágios à mão: os
arquivos em `.claude/skills/` são Markdown puro e servem de checklist.

Este arquivo não duplica o conteúdo do `GUIDE.md` nem do `docs/workflow.md`:
resume só o que um agente não pode ignorar. Se uma regra mudar, mude em
`docs/workflow.md` e ajuste o resumo aqui.
