# Branch develop e release automático

Status: approved by Luis on 2026-12-10
Branch: chore/develop-e-release-automatico

## Por quê

Hoje todo PR vai direto para a `main`, e cada PR que muda o app sobe a versão. Lançar exige um passo humano a mais: criar a tag `vX.Y.Z` ou `mobile-vX.Y.Z` à mão para o `release.yml` ou o `mobile-apk.yml` rodar. Na prática, a `main` mistura "pronto para lançar" com "acabou de entrar", e a tag manual atrasa ou fica esquecida (ou não bate com a versão do arquivo).

O Luis quer separar as duas coisas. O trabalho do dia a dia entra numa branch `develop`. A `main` passa a significar "lançado". Quando uma mudança chega na `main` com uma versão nova de um app, o CI/CD cria sozinho a tag e o Release daquele app.

## Objetivos

- Existe uma branch `develop`, criada a partir da `main`. Ela é a branch padrão do repositório e o destino de todo PR de feature, fix e chore.
- A `main` só recebe o PR de release (`develop → main`) e os hotfixes.
- Um push na `main` em que `apps/desktop/package.json` tem uma versão sem tag `vX.Y.Z` cria um Release do desktop: builds Windows/macOS/Linux, tag e Release em **rascunho**.
- O mesmo vale para o celular: `apps/mobile/app.json` (`expo.version`) sem tag `mobile-vX.Y.Z` gera o APK assinado, a tag e o Release em rascunho, com `--latest=false`.
- Os dois apps são independentes. Um merge que sobe só o celular não gera nada do desktop, e vice-versa. Um merge que sobe os dois gera os dois.
- As notas do Release continuam listando só os PRs que mexeram naquele app, agora que eles entram pela `develop`.

## Fora do escopo

- Publicar o Release automaticamente: ele continua em rascunho, e um humano confere os arquivos, escreve o resumo e publica.
- Subir a versão automaticamente (por exemplo, a partir das mensagens de commit). A versão continua sendo editada à mão.
- Rodar o build de release fora do GitHub Actions. O macOS só builda lá.
- Mudar como os apps instalados procuram atualização (`electron-updater` e o `useAutoUpdateCheck` do celular): eles continuam lendo só Releases **publicados**.
- O firmware do ESP32 e o `sync-server` (Worker): continuam sem release automático.

## Decisões (de Luis)

- O Release automático sai como **rascunho**. Um humano publica.
- A versão sobe **no PR de release `develop → main`**, uma vez, para cada app que mudou. Os PRs para a `develop` não mexem em versão.
- **Hotfix direto na `main`** é permitido só para bug urgente. A branch `hotfix/<slug>` sai da `main`, o PR vai para a `main` e sobe o PATCH, e depois a `main` é mesclada de volta na `develop`.
- O CD roda no **GitHub Actions** (o repositório é público). Os testes continuam rodando no PC antes de cada merge, e o CI não substitui isso.

## Decisões do construtor (o agente decidiu; o humano pode mudar)

- **Um workflow novo, `auto-release.yml`, disparado por `push` na `main`**, chama os workflows existentes como reutilizáveis (`workflow_call`). Motivo: uma tag criada pelo `GITHUB_TOKEN` **não dispara** outro workflow. Então "criar a tag e deixar o `release.yml` rodar sozinho" não funciona sem um token pessoal, e não quero um token pessoal com escrita guardado no CI.
- O `release.yml` e o `mobile-apk.yml` ganham a entrada `workflow_call` com `tag`, e continuam aceitando o push de tag manual. O push de tag manual fica como plano B: cota acabou, ou um rerun que o automático não cobre.
- **A tag só nasce no fim, no job `release`, depois de todos os builds passarem.** Ela aponta para o commit do merge na `main` (`github.sha`) e é criada pela API com `contents: write`, só nesse job. Se um build falha, nenhuma tag é criada, e o "Re-run failed jobs" ou o próximo push na `main` tentam de novo.
- **Detecção** (job `detect`, somente leitura): para cada app, lê a versão do arquivo e lista as tags do repositório.
  - Já existe tag com essa versão: nada a lançar. O resumo do job diz `Desktop 1.18.0 já tem a tag v1.18.0: nada a lançar.` (ou `Celular 0.10.1 já tem a tag mobile-v0.10.1: nada a lançar.`).
  - A versão é **menor** que a maior versão **publicada** do mesmo app (tag com Release publicado; as tags de experimento `v2.0.0`…`v2.0.5` e `v3.4.1`, sem Release, não contam, como já faz o atualizador): o job falha com `A versão do desktop (1.17.0) é menor que a última publicada (v1.18.0). Suba a versão no PR de release.` (ou `A versão do celular (…) é menor que a última publicada (mobile-v…)…`). Um erro de versão em qualquer app falha a detecção e nada é lançado naquele merge: os dois apps vêm no mesmo PR de release, e o humano corrige os dois juntos.
  - A versão é maior e não tem tag: segue para o build daquele app.
  - A versão não é `X.Y.Z`: o job falha com `Versão fora do padrão X.Y.Z em <arquivo>: <valor>.`
- **Concorrência**: um grupo `auto-release` sem cancelamento. Dois merges seguidos rodam em fila. Antes de criar a tag, o job `release` confere de novo se ela já existe e, se existe, termina sem erro com `A tag <tag> já existe: outro run já lançou esta versão.`
- **APK e o environment `mobile-release`**: hoje esse environment só aceita refs que casam com a tag `mobile-v*`, e pede a aprovação do Luis. Ele passa a aceitar também a branch `main`, e a aprovação continua: cada APK automático espera o Luis clicar em "Approve" no Actions (o GitHub manda e-mail), porque esse job tem a chave de assinatura. Sem aprovação em 30 dias, o run expira sem tag.
- **O PR de release usa "Create a merge commit"**, nunca squash nem rebase. Squash faz a `develop` e a `main` divergirem a cada release. O texto do template de PR e o `docs/workflow.md` dizem isso.
- **Notas do Release**: o `release-notes.mjs` hoje lê só os merges de primeiro pai da `main` (`--first-parent`). Com a `develop`, eles seriam só os PRs de release. O script passa a ler **todos** os merges de PR entre a tag anterior e a nova, e ignora os que vêm da `develop` ou da `main` (`Merge pull request #N from <owner>/develop|main`: o PR de release e o merge de volta). Assim a lista mostra os PRs de feature/fix de verdade, filtrados pelo app como hoje. Um hotfix aparece como qualquer PR.
- `Quality` (`quality.yml`) passa a rodar também no push da `develop`.
- O `develop` vira a branch padrão do repositório. Assim o GitHub, o `gh pr create` sem `--base` e o Dependabot apontam para ela.
- As skills e os agentes que usam `origin/main` como base (`sagyou-spec`, `-build`, `-fix`, `-review`, `-status`, `-pr`, `sagyou-test-runner`, `sagyou-ui-reviewer`) passam a usar `origin/develop`. O `sagyou-pr` abre PR com `--base develop`. Exceção: num `hotfix/<slug>`, a base é a `main`.

## Comportamento

**Fluxo do dia a dia**

1. A branch `feature/`, `fix/` ou `chore/<slug>` sai da `origin/develop`.
2. O PR vai para a `develop`, sem subir versão. Um humano faz o merge.
3. Para lançar, alguém abre o PR `develop → main` ("release"). Esse PR sobe a versão de cada app que mudou desde a última tag dele (as mesmas regras SemVer de hoje: desktop em `package.json` + lock, celular em `app.json` + `package.json` + lock + `versionCode`) e diz qual versão subiu e por quê. A versão é subida antes, num PR `chore/release-<versões>` para a `develop` (a `develop` é protegida, então o PR de release, com head `develop`, não recebe commits próprios; decisão do plano); o que importa é que a versão nova esteja na `main` depois do merge.
4. Um humano faz o merge com merge commit.
5. O `auto-release.yml` roda: detecta, builda, cria a tag e o Release em rascunho de cada app com versão nova.
6. Um humano confere os arquivos do rascunho, troca a linha "✍️ Antes de publicar" e publica.

**Hotfix**

1. A branch `hotfix/<slug>` sai da `origin/main`.
2. O PR vai para a `main`, com a correção, o teste de regressão e o PATCH do app afetado.
3. O merge dispara o release como acima.
4. Depois, um PR `main → develop` traz a correção de volta. Se a `develop` já tinha subido a versão do mesmo app, o conflito de versão se resolve ficando com a maior.

**Bordas**

- Merge na `main` sem versão nova (por exemplo, um PR de release que só mudou docs, ou alguém esqueceu de subir a versão): nada é lançado, e o resumo do run diz isso para cada app. Não falha.
- Merge que sobe os dois apps: dois Releases independentes. A falha do APK não impede o Release do desktop, e vice-versa.
- Release em rascunho que ninguém publicou ainda: a tag já existe (é criada antes do rascunho), então o próximo push na `main` não cria um segundo rascunho da mesma versão.
- Tag empurrada à mão: roda como hoje (`release.yml`/`mobile-apk.yml` por tag). Se a tag já existe, o automático não faz nada.
- A cota do Actions acabou ou o run falhou: não existe tag. Basta dar rerun no run ou empurrar a tag à mão.
- Push na `main` por um commit que não seja merge (não deveria acontecer, a `main` é protegida): tratado igual a qualquer push.

## Dados

Sem mudança de dados. Nada no SQLite, no `userData`, no backup ou no sync. Mudam só os workflows, o script de notas, os documentos e as skills.

## Telas

Nenhuma tela do app muda. O que o humano vê está no GitHub:

- O resumo do run do `auto-release.yml`: uma linha por app, dizendo "lançando vX.Y.Z", "nada a lançar" ou o erro.
- O rascunho do Release, igual ao de hoje.

## Passos manuais no GitHub (feitos uma vez, com o OK do Luis)

- Criar a `develop` a partir da `main`, depois do merge deste trabalho.
- Tornar a `develop` a branch padrão.
- Proteger a `develop` como a `main`: sem force-push, sem apagar, merge só por PR.
- Adicionar a branch `main` à política de deploy do environment `mobile-release` como regra do tipo **Branch** (a de `mobile-v*` continua do tipo **Tag**), mantendo o revisor obrigatório. Conferir com `gh api repos/luisgomes2002/Sagyou/environments/mobile-release/deployment-branch-policies`: cada entrada mostra `type`. Uma regra `main` sem tipo casaria também uma **tag** chamada `main`, por onde alguém com push assinaria um APK com código próprio (achado da revisão de segurança).
- Proteger as tags `v*` e `mobile-v*` com um ruleset (só administradores criam; ninguém move nem apaga), recomendado pela mesma revisão.
- PRs abertos contra a `main` na hora da troca passam a apontar para a `develop` (mudar a base no GitHub).

## Perguntas em aberto

<!-- vazia -->
