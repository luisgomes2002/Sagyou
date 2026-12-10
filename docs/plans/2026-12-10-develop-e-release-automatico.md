# Plano de implementação: Branch develop e release automático

Status: approved by Luis on 2026-12-10
Spec: docs/specs/2026-12-10-develop-e-release-automatico.md
Branch: chore/develop-e-release-automatico

**Objetivo:** um push na `main` com versão nova de um app cria sozinho a tag e o Release em rascunho daquele app, e o dia a dia passa a entrar pela `develop`.

**Arquitetura:** um workflow novo, `auto-release.yml` (push na `main`), roda um job somente leitura, `detect`. Esse job chama um script puro (`release-detect.mjs`), que decide o que lançar, e depois chama `release.yml` e `mobile-apk.yml` como workflows reutilizáveis (`workflow_call`, entrada `tag`). A tag nasce pela API só no job `release`, depois dos builds, apontando para `github.sha`. O `release-notes.mjs` passa a ler os merges vindos da `develop` e aceita um commit como fim do intervalo, porque no modo automático a tag ainda não existe quando as notas são geradas.

## Restrições Globais

- Tags: desktop `vX.Y.Z` (de `apps/desktop/package.json` `version`), celular `mobile-vX.Y.Z` (de `apps/mobile/app.json` `expo.version`).
- Release sempre em **rascunho**. Celular com `--latest=false`. Nunca publicar pelo CI.
- Só o job `release` de cada workflow tem `contents: write`. `detect` e `notes` só leem. Toda action é fixada por SHA. `persist-credentials: false` em todo checkout.
- `auto-release.yml` dispara **só** por `push` em `main`. Sem `pull_request`, sem `secrets: inherit`. Os secrets do APK são do environment `mobile-release` e chegam ao job pelo `environment:` do workflow chamado.
- Concorrência **por app**, nos jobs `desktop` e `mobile` do `auto-release.yml`: `group: auto-release-desktop` / `auto-release-mobile`, `cancel-in-progress: false` (decisão do construtor). Motivo: o APK espera a aprovação do environment, e um grupo no workflow inteiro seguraria um hotfix do desktop até a aprovação. O GitHub guarda só um run pendente por grupo; o mais novo cobre o cancelado, porque lê a mesma versão ou uma maior.
- Textos exatos (do `release-detect.mjs`, que vão para o resumo do run):
  - `Desktop 1.19.0: lançando v1.19.0.` / `Celular 0.11.0: lançando mobile-v0.11.0.`
  - `Desktop 1.18.0 já tem a tag v1.18.0: nada a lançar.` / `Celular 0.10.1 já tem a tag mobile-v0.10.1: nada a lançar.`
  - Job `release` com tag e Release já existentes: `O Release <tag> já existe: outro run já lançou esta versão.`
  - `A versão do desktop (1.17.0) é menor que a última publicada (v1.18.0). Suba a versão no PR de release.` / `A versão do celular (0.9.0) é menor que a última publicada (mobile-v0.10.1). Suba a versão no PR de release.`
  - `Versão fora do padrão X.Y.Z em apps/desktop/package.json: 1.2.` (e `apps/mobile/app.json` para o celular)
- Ordem das regras de detecção (decisão do construtor): formato → **menor que a última publicada** (estritamente menor; erro) → tag já existe (nada a lançar) → lançar. A regra "menor" vem antes para que uma versão antiga que já tem tag falhe alto em vez de passar calada.
- **Tag sem Release** (decisão do construtor): o job `release` pula só quando existem a tag **e** um Release para ela (rascunho ou publicado; o `GITHUB_TOKEN` com `contents: write` enxerga rascunhos). Se existe só a tag, porque o upload caiu depois de criá-la, o rerun cria o rascunho sobre a tag que já existe. A detecção continua dizendo "já tem a tag" no próximo push, e o conserto é o "Re-run failed jobs".
- **O PR de release tem sempre head `develop`** (decisão do construtor, forçada pela `develop` protegida). A versão sobe antes, num PR `chore/release-<versões>` para a `develop`. Assim o filtro das notas só precisa excluir `develop` e `main`.
- Push de tag manual continua funcionando como hoje (plano B). O `workflow_dispatch` se comporta como hoje nos dois workflows: no celular nunca cria Release; no desktop, um "Run workflow" sobre uma tag cria, como já cria.
- Tags de experimento sem Release no repositório: `v2.0.0`…`v2.0.5` e `v3.4.1`.
- Sem mudança de dados persistidos.

## Foco de Review

1. **Tags de experimento antigas** (`v2.0.1`…`v3.4.1`, sem Release): não podem fazer a versão 1.x do desktop parecer menor. Só contam as tags com Release publicado. Testado na Task 2.
2. **Build falhou = nenhuma tag; upload falhou = tag sem Release que o rerun completa.** A criação da tag é um passo do job `release`, que depende de todos os builds. Testado na Task 3 (ordem e `needs` conferidos no YAML).
3. **Chave de assinatura do APK** fora do alcance de PRs e da `develop`. O `auto-release.yml` só roda em push na `main`, não repassa secrets, e o environment continua com revisor obrigatório. Testado na Task 3.
4. **Notas no modo automático:** a tag ainda não existe, então o intervalo termina em `github.sha`. Os PRs de feature que entraram pela `develop` aparecem; o PR de release (`from <owner>/develop`) e o merge de volta (`from <owner>/main`) não. Testado na Task 1.
5. **Build duplicado:** a tag criada pelo `GITHUB_TOKEN` não dispara o `release.yml`/`mobile-apk.yml` por tag. Logo, cada versão builda uma vez, e o caminho por tag manual continua intacto. Testado na Task 3 (o gatilho `push: tags` continua; a tag é criada só com `inputs.tag != ''`).

### Task 1: notas do Release enxergam os PRs que entraram pela develop

**Arquivos:** Modificar `apps/desktop/scripts/release-notes.mjs`, `apps/desktop/scripts/release-notes.d.mts` / Teste `apps/desktop/src/main/__tests__/release-notes.test.ts`
**Interfaces:** Produz `collect(tag: string, repo: string, ref?: string): string` (ref padrão = `tag`) e o CLI `node release-notes.mjs <tag> <owner/repo> [commit]`.

- [ ] Passo 1: escreva os testes que falham, em `release-notes.test.ts`:
  - `pullRequestOf('Merge pull request #90 from luisgomes2002/develop', 'release: desktop 1.19.0\n')` → `null`
  - `pullRequestOf('Merge pull request #91 from luisgomes2002/main', 'chore: main de volta na develop\n')` → `null`
  - `pullRequestOf('Merge pull request #92 from luisgomes2002/feature/develop-tools', 'feat: x\n')` → `{ number: 92, title: 'feat: x' }` (só o nome exato da branch é excluído)
  - Um teste de `collect` num repositório git temporário (`mkdtempSync` + `git init -b main`, com cada comando git rodando com `-c user.name=t -c user.email=t@t -c commit.gpgsign=false`, porque os runners do CI não têm identidade git; commits com `--allow-empty` não servem porque o filtro olha arquivos, então grave arquivos reais). Ele tem a tag `v1.0.0` na main, a branch `develop` com dois merges `--no-ff` de PRs (`Merge pull request #10 from o/feature/a` tocando `apps/desktop/a.ts`; `#11 from o/feature/b` tocando `apps/mobile/b.ts`) e o merge `--no-ff` da develop na main (`Merge pull request #12 from o/develop`). `collect('v1.1.0', 'o/r', <sha da main>)` contém `- feat a (#10)`, e não contém `#11` nem `#12`. Com `ref` omitido e a tag `v1.1.0` criada, o resultado é o mesmo. O `cwd` do git vem de um parâmetro interno opcional (`collect(tag, repo, ref, cwd)`) para o teste não depender do repositório real.
- [ ] Passo 2: rode `npm test -w sagyou -- src/main/__tests__/release-notes.test.ts`. Esperado: FALHA (`pullRequestOf` ainda devolve o #90 e o #91, e o `collect` atual ignora `ref` e `cwd`, então lê o repositório real em vez do temporário).
- [ ] Passo 3: implemente em `release-notes.mjs`.
  - `pullRequestOf` devolve `null` quando o assunto casa com `/^Merge pull request #\d+ from [^/\s]+\/(develop|main)$/`.
  - `collect(tag, repo, ref = tag, cwd)` usa `${previous}..${ref}` sem `--first-parent`.
  - O CLI aceita o terceiro argumento `commit`.
  - Atualize o comentário do topo e o `.d.mts`.
- [ ] Passo 4: rode o mesmo comando. Esperado: PASSA.
- [ ] Passo 5: commit `feat(release): notas enxergam os PRs que entraram pela develop`

### Task 2: script que decide o que lançar

**Arquivos:** Criar `apps/desktop/scripts/release-detect.mjs`, `apps/desktop/scripts/release-detect.d.mts` / Teste `apps/desktop/src/main/__tests__/release-detect.test.ts`
**Interfaces:** Consome `tagInfo` de `release-notes.mjs`. Produz:
- `decideRelease({ app: 'desktop' | 'mobile', version: string, file: string, tags: string[], releasedTags: string[] }): { action: 'release', tag, message } | { action: 'none', message } | { action: 'error', message }`
- CLI `node apps/desktop/scripts/release-detect.mjs <arquivo-com-tags-publicadas>`: lê as duas versões dos arquivos, as tags por `git tag --list` e as tags publicadas do arquivo (uma por linha). Grava `desktop=<tag ou vazio>` e `mobile=<tag ou vazio>` em `$GITHUB_OUTPUT`, uma linha por app em `$GITHUB_STEP_SUMMARY` e no stdout, e sai com código 1 se algum app deu `error`, depois de escrever as duas linhas.

- [ ] Passo 1: escreva o teste que falha, com estes casos e as mensagens exatas das Restrições Globais:
  - desktop `1.19.0`, tags com `v1.18.0` e `v3.4.1`, publicadas com `v1.18.0` → `release`, `v1.19.0`
  - desktop `1.18.0` com a tag `v1.18.0` → `none`
  - desktop `1.17.0`, tags com `v1.17.0` e `v1.18.0`, publicadas com as duas → `error` "menor que a última publicada (v1.18.0)" (a regra "menor" vem antes de "já tem a tag")
  - desktop `1.19.0` sem nenhuma publicada → `release` (primeira versão)
  - celular `0.11.0`, tags `mobile-v0.10.1` e `v9.0.0` (do outro app) → `release` `mobile-v0.11.0`
  - celular `0.9.0`, tags e publicadas com `mobile-v0.9.0` e `mobile-v0.10.1` → `error` com "celular"
  - versão `1.2` → `error` `Versão fora do padrão X.Y.Z em apps/desktop/package.json: 1.2.`
  - versão `01.2.3` → mesmo erro de formato (sem zero à esquerda, como no SemVer)
  - a versão é igual a uma tag de experimento sem Release (`2.0.1` com a tag `v2.0.1`, publicada só `v1.18.0`) → `none` com "já tem a tag" (o aviso no resumo é a proteção; está documentado no workflow.md, Task 4)
- [ ] Passo 2: rode `npm test -w sagyou -- src/main/__tests__/release-detect.test.ts`. Esperado: FALHA (o módulo não existe).
- [ ] Passo 3: implemente `release-detect.mjs`. A função pura fica separada do CLI, com o mesmo `import.meta.url` guard do `release-notes.mjs`. Formato: `/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/`.
- [ ] Passo 4: rode o mesmo comando. Esperado: PASSA. Rode também o CLI à mão neste repositório, com um arquivo de publicadas gerado por `gh release list --exclude-drafts --limit 1000 --json tagName --jq '.[].tagName'` e `GITHUB_OUTPUT`/`GITHUB_STEP_SUMMARY` apontando para arquivos no scratchpad. Esperado: as duas linhas "nada a lançar" (desktop 1.18.0, celular 0.10.1), código 0.
- [ ] Passo 5: commit `feat(release): script que decide o que lançar a partir das versões`

### Task 3: workflows

**Arquivos:** Criar `.github/workflows/auto-release.yml` / Modificar `.github/workflows/release.yml`, `.github/workflows/mobile-apk.yml`, `.github/workflows/quality.yml` / Teste `apps/desktop/src/main/__tests__/release-config.test.ts`
**Interfaces:** Consome o CLI da Task 2 e o terceiro argumento do CLI da Task 1. Produz `workflow_call` com entrada `tag` (string, obrigatória) nos dois workflows de release.

- [ ] Passo 1: escreva os testes que falham em `release-config.test.ts`. As asserções são por texto, como as que já existem.
  - `auto-release.yml`:
    - dispara só por `push` com `branches:\n      - main`, e não contém `pull_request` nem `workflow_dispatch`;
    - tem `group: auto-release` e `cancel-in-progress: false`;
    - tem `permissions:\n  contents: read` no topo;
    - o job `detect` faz checkout com `fetch-depth: 0` (para trazer as tags), lista as publicadas com `--exclude-drafts`, passa `GH_TOKEN: ${{ github.token }}` e roda `release-detect.mjs`;
    - tem `uses: ./.github/workflows/release.yml` e `uses: ./.github/workflows/mobile-apk.yml`, cada um com `tag: ${{ needs.detect.outputs.<app> }}` e `if:` de saída não vazia;
    - não contém `secrets: inherit`;
    - toda action `uses:` externa é fixada por SHA. Estenda o teste "fixa toda action por SHA" para varrer os quatro workflows, excluindo do regex os `uses: ./` (workflows locais, que não têm SHA).
    - os jobs `desktop` e `mobile` têm `group: auto-release-desktop` / `group: auto-release-mobile` com `cancel-in-progress: false`.
  - `release.yml`:
    - tem `workflow_call:` com `tag:`;
    - `TAG: ${{ inputs.tag || github.ref_name }}`;
    - o passo que cria a tag tem `if: inputs.tag != ''` e chama `git/refs` com `sha=$GITHUB_SHA`, e vem antes do passo do `softprops/action-gh-release`, que fica condicionado a não ter pulado;
    - as notas rodam `release-notes.mjs "$TAG" "$GITHUB_REPOSITORY" "$GITHUB_SHA"` (num workflow chamado, `GITHUB_REF_NAME` é `main`);
    - o passo de skip confere `gh release view "$TAG"`, e não só a ref da tag;
    - o gatilho `tags:\n      - 'v*.*.*'` continua.
  - `mobile-apk.yml`: o mesmo, mais a condição de `notes`/`release`, `inputs.tag != '' || (github.event_name == 'push' && startsWith(github.ref, 'refs/tags/mobile-v'))`, e `gh release create "$TAG" … --target "$GITHUB_SHA"`. Atualize os testes atuais que fixam a condição antiga e o `GITHUB_REF_NAME` nos dois workflows: em `release-config.test.ts`, as linhas 61 (`GITHUB_REF_NAME#v`), 118 (`if: startsWith(github.ref, 'refs/tags/')` do `release`), 227 e 239 (`release-notes.mjs "$GITHUB_REF_NAME"`) e 262 (o `if` do "Tag matches app.json"), e as asserções do job `release` do APK.
  - `quality.yml`: o push cobre `- main` e `- develop`.
- [ ] Passo 2: rode `npm test -w sagyou -- src/main/__tests__/release-config.test.ts`. Esperado: FALHA (o arquivo novo não existe e as condições mudaram).
- [ ] Passo 3: implemente.
  - Em `release.yml`, adicione `env: TAG` no nível do workflow. `check` confere `TAG` contra o `package.json` quando `inputs.tag != '' || startsWith(github.ref, 'refs/tags/')`. `notes` e `release` rodam nessa mesma condição. O `release` ganha `GH_TOKEN: ${{ github.token }}` e o passo `tag` (id `tag`, `if: inputs.tag != ''`). Se `gh release view "$TAG" --repo "$GITHUB_REPOSITORY"` acha um Release, ele escreve `O Release <tag> já existe: outro run já lançou esta versão.` no `$GITHUB_STEP_SUMMARY` e `skip=true`. Senão, se a ref `gh api repos/$GITHUB_REPOSITORY/git/ref/tags/$TAG` não existe, cria por `gh api repos/$GITHUB_REPOSITORY/git/refs -f ref=refs/tags/$TAG -f sha=$GITHUB_SHA`. Com a tag existente e sem Release, segue sem criar. As notas usam `"$TAG"` como primeiro argumento. O `softprops` recebe `tag_name: ${{ env.TAG }}` e `target_commitish: ${{ github.sha }}`.
  - O `mobile-apk.yml` segue o mesmo desenho, com `gh release create` no lugar do `softprops`.
  - No `auto-release.yml`, os jobs `desktop` e `mobile` têm `permissions: contents: write` (o teto do que o chamado pode pedir) e nenhum outro.
  - Comente no YAML por que a tag é criada pela API e por que isso não redispara o workflow por tag.
- [ ] Passo 4: rode o mesmo comando. Esperado: PASSA. Rode o actionlint no Docker: `docker run --rm -v "<repo>:/repo" -w /repo rhysd/actionlint:latest -color`. Esperado: nenhum erro nos quatro workflows.
- [ ] Passo 5: commit `feat(ci): release automático quando a versão nova chega na main`

### Task 4: documentos, skills e agentes apontam para a develop

**Arquivos:** Modificar `docs/workflow.md`, `AGENTS.md`, `CLAUDE.md`, `GUIDE.md`, `README.md`, `.github/pull_request_template.md`, `.github/copilot-instructions.md` e `GEMINI.md` (só se repetem a regra da `main`), `.claude/skills/sagyou-{spec,build,fix,review,status,pr}/SKILL.md`, `.claude/agents/sagyou-{test-runner,ui-reviewer}.md` / Teste: nenhum automático. A verificação é por `grep` (passo 4).
**Interfaces:** nenhuma.

- [ ] Passo 1: `docs/workflow.md`.
  - Na tabela, o estágio 5 vira "pull request para `develop`" e o 6 vira "o CI cria tag e rascunho ao chegar na `main`; **um humano** publica".
  - Seção Git:
    - branches saem de `origin/develop`;
    - `hotfix/<slug>` sai de `origin/main` e tem PR para `main`, e depois vem o PR `main → develop`;
    - o PR de release `develop → main` sempre com merge commit;
    - nunca commitar direto na `main` nem na `develop`.
  - Seção Versão:
    - a versão sobe no PR de release (ou num `chore/release-…` para a `develop` antes dele), não em cada PR;
    - o `auto-release.yml` e os textos do resumo;
    - a armadilha das tags de experimento `v2.0.0`…`v2.0.5` e `v3.4.1` (o desktop nunca deve usar essas versões; o resumo diria "já tem a tag");
    - a versão sobe por PR `chore/release-<versões>` para a `develop`; o PR de release tem sempre head `develop`;
    - o plano B (rerun ou tag manual).
- [ ] Passo 2: aplique o mesmo resumo em `AGENTS.md`, no parágrafo Workflow do `CLAUDE.md`, nas menções a "tag `mobile-v*` gera…" e "the workflow publishes a draft" do `CLAUDE.md`/`GUIDE.md`, e nos passos de release do README (linhas 184, 208, 218, 223–224). O ambiente `mobile-release` passa a aceitar as tags `mobile-v*` **e** a branch `main`. No PR template, a seção Versão ganha: "PR para a `develop`: não muda. PR de release ou hotfix: a versão nova de cada app." E mais uma linha: "PR de release (`develop → main`): faça o merge com **Create a merge commit**, nunca squash nem rebase."
- [ ] Passo 3: nas skills e nos agentes, troque `origin/main` por `origin/develop` como base. Exceções: `hotfix/<slug>` e o PR de release usam `origin/main`. Também o `gh pr create --base main` vira `--base develop` (`--base main` só para hotfix e release). A linha "push para `main`" do `sagyou-build` vira "push para `main` ou `develop`".
- [ ] Passo 4: `git grep -n "origin/main\|--base main" -- .claude AGENTS.md docs/workflow.md`. Esperado: só as exceções de hotfix/release. `npm test -w sagyou -- src/renderer/src/__tests__/guide` passa (o guia fixa literais do README; nenhum deles muda aqui, mas confirma).
- [ ] Passo 5: commit `docs(workflow): develop como base e release automático na main`

### Task 5: verificação, review e PR

- [ ] Rode a suíte completa no PC: `npm run typecheck`, `npm test`, `npm run lint` (só erros novos nos arquivos alterados) e o actionlint no Docker. Relate quantos passaram e quantos falharam.
- [ ] `/sagyou-review`, e depois `/sagyou-pr`. **Este PR vai para a `main`**, porque a `develop` ainda não existe. É o último PR que não passa por ela. Versão: desktop e celular não mudam (só CI e docs). O merge deste PR roda o `auto-release.yml` pela primeira vez. Esperado: "nada a lançar" para os dois apps (desktop 1.18.0 e celular 0.10.1 já têm tag).
- [ ] Depois do merge, e só com o OK do Luis para cada um, faça os passos manuais da spec com o token `perfil`:
  1. Criar a `develop` a partir da `main`: `gh api repos/luisgomes2002/Sagyou/git/refs -f ref=refs/heads/develop -f sha=<main>`.
  2. Tornar a `develop` a branch padrão.
  3. Proteger a `develop`.
  4. Adicionar a branch `main` à política do environment `mobile-release`.
  5. Mudar a base dos PRs abertos para a `develop`.

  Se o token não tiver permissão de administração para algum deles (403), liste o passo para o Luis fazer em Settings, sem mexer no token.
