# Sagyou

**Seu espaço de trabalho pessoal, no seu computador.** Tarefas, hábitos, metas, finanças e notas em um só app, com sessões de agentes de código (Codex, Claude Code, OpenCode) rodando ao lado, em terminais isolados, e um app Android que sincroniza com ele.

![Electron](https://img.shields.io/badge/Electron-47848F?style=flat&logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-61DAFB?style=flat&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=flat&logo=sqlite&logoColor=white)
![Local-first](https://img.shields.io/badge/Local--first-brightgreen?style=flat)

- **Local de verdade.** Tudo fica em um banco SQLite na sua máquina. Sem conta, sem telemetria. A sincronização com outros PCs e com o celular é opcional e passa por um servidor seu, com tudo cifrado antes de sair do aparelho.
- **Um app, várias áreas.** Kanban, planejamento, hábitos, metas, finanças, canvas, grafo e arquivos compartilham os mesmos projetos.
- **IA do jeito que você já usa.** Em vez de um chat próprio, o Sagyou abre o CLI que você já tem instalado, numa worktree Git isolada, e dá a ele acesso controlado aos seus dados por MCP.

---

## Instalação

Baixe o instalador da sua plataforma na página de [Releases](https://github.com/luisgomes2002/Sagyou/releases):

| Plataforma | Formato             |
| ---------- | ------------------- |
| Windows    | instalador `.exe`   |
| macOS      | `.dmg`              |
| Linux      | `.AppImage`, `.deb` |

No Linux (x86_64) é preciso glibc 2.35 ou mais nova: Ubuntu 22.04+, Linux Mint 21+, Debian 12+, Fedora 36+ e distros de lançamento contínuo, como Arch. O `.AppImage` também precisa do FUSE 2 (`libfuse2`).

Depois de instalado, o Sagyou procura uma versão nova toda vez que abre, baixa em segundo plano e mostra **"Reiniciar e instalar"** quando ela estiver pronta. Seus dados ficam onde estão. O app procura a maior versão `vX.Y.Z` publicada nos Releases (o selo "Latest" e os releases do celular não interferem). A primeira versão com esse recurso precisa ser instalada à mão. No macOS, enquanto o app não tem assinatura da Apple, ele só avisa e abre a página do Release. Com a sincronização ligada, ela espera a atualização terminar antes de falar com a nuvem.

Não é preciso instalar Python, Node nem nada além do app. Para usar as sessões de código, tenha ao menos um dos CLIs (Codex, Claude Code ou OpenCode) instalado e autenticado.

---

## O que tem dentro

### Organização

| Área             | O que faz                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------- |
| **Início**       | Painel com o resumo do dia: tarefas, hábitos, metas e saldo                                                   |
| **Board**        | Kanban por projeto com colunas próprias, sprints, prioridades, tags, imagens e vários cronômetros simultâneos |
| **Próximas**     | Tarefas com prazo, em ordem de vencimento                                                                     |
| **Concluídas**   | Histórico do que já foi entregue                                                                              |
| **Planejamento** | Agenda semanal com blocos de horário ligados a tarefas e hábitos                                              |
| **Canvas**       | Notas adesivas livres, conectáveis e ligadas a tarefas, editadas num painel ao lado do canvas (salva sozinho), mais blocos de texto |
| **Grafo**        | Mapa interativo das relações entre projetos, tarefas, notas, metas, hábitos e memórias                        |
| **Arquivos**     | Anexos por projeto, guardados localmente e pesquisáveis pelo conteúdo (PDF, DOCX, planilhas e mais)           |

### Vida pessoal

| Área           | O que faz                                                                                           |
| -------------- | --------------------------------------------------------------------------------------------------- |
| **Hábitos**    | Registro diário com histórico e sequência                                                           |
| **Metas**      | Metas de quantidade (progresso acumulado) ou de conclusão única, opcionalmente ligadas a um projeto |
| **Relatórios** | Visão geral da sua produtividade                                                                    |

### Financeiro

- Tabelas de transações em **BRL, USD e JPY**, com valores guardados como decimais exatos (nada de erro de arredondamento).
- **Perfis financeiros** separados (ex.: pessoal e empresa), cada um com suas tabelas e categorias.
- **Detalhamento de lançamentos**: divida uma fatura de cartão em itens com categoria própria, sem contar o valor duas vezes. O que não foi detalhado aparece como "Cartão não detalhado".
- Faturas espelhadas entre tabelas, transferências entre moedas, dívidas com pagamentos parciais, metas financeiras, listas de compras e análises por categoria.
- Comprovantes anexados, histórico de alterações e marcação de conciliação bancária.
- Visão **consolidada** que mantém cada moeda separada e mostra a conversão só como referência.

### Ferramentas

- **Busca global (Ctrl+K)** em tudo: tarefas, notas, metas, transações, arquivos e memórias, com filtros por área e projeto.
- **Exportação para Excel** de projetos, tarefas, hábitos, metas e finanças.
- **Importação via IA**: o botão "Copiar tudo" gera um prompt com schema e tags; cole o JSON que o modelo devolver para criar tarefas.
- **Backup completo** em um único `.json`, com anexos, imagens e memórias. Snapshots automáticos ao abrir e a cada hora (os sete mais recentes ficam guardados).
- **Senha opcional** para bloquear o app (**Configurações → Segurança**), com bloqueio automático depois de um tempo sem usar o computador (5 min a 1 h) e quando o Windows bloqueia a tela ou suspende.
- **Fica na bandeja**: no Windows, o X esconde a janela e o Sagyou continua rodando (sessões de código, MCP e sincronização); **Sair** no ícone encerra. Opção de **iniciar com o Windows** já escondido na bandeja. Abrir o Sagyou de novo mostra a janela que já está aberta.
- Tema, escala de texto e opções de acessibilidade.

---

## Sessões de código

Em **Sessões de código** (seção IA da barra lateral) você abre um terminal com **Codex**, **Claude Code** ou **OpenCode**, exatamente como rodaria `codex` ou `claude` à mão. Cada CLI usa a própria conta e guarda o próprio histórico. O Sagyou não chama modelo por API, não guarda chaves e não mede gasto de tokens.

As sessões abertas aparecem em abas acima do terminal; o **+** abre outra: um **Agente** ou um **Terminal** comum do PC (PowerShell ou o seu shell), sem agente, MCP nem worktree, que começa na sua pasta de usuário ou na de um projeto. O que você roda nele vale direto nos seus arquivos.

- **Lado a lado:** arraste uma aba para um dos lados do terminal na tela e ela divide ali; solte o título do painel nas abas para tirá-lo. Dá para ter várias divisões (até 6 painéis cada), com as abas de cada uma juntas, até fechar o Sagyou.
- **Mais espaço:** `Ctrl+Shift+F` esconde tudo e volta. A barra lateral se recolhe para uma coluna de ícones com as cores dos projetos.
- **Fundo do terminal:** em Configurações → Aparência, sólido, transparente ou fosco (Windows 11), com a opacidade de 50% a 100%. Trocar o tipo reinicia o app.
- **Contexto ao vivo:** com o Claude Code, o painel de detalhes mostra os `.md` carregados e lidos, as skills e as chamadas de MCP, lidos do registro do próprio CLI (só nomes e caminhos).
- `Alt+1…9` vai à aba nessa posição e `Ctrl+Tab` à próxima.
- Os atalhos aparecem numa linha embaixo dos terminais e em **Como funciona → Atalhos de teclado**.

**Atalhos no app todo:** `Ctrl+1` a `Ctrl+9` trocam de tela (Início, Board, Financeiro, Sessões de código, Próximas, Metas, Hábitos, Planejamento, Canvas) e `Ctrl+,` abre as Configurações (`⌘` no macOS). A tecla aparece onde funciona: no item da barra lateral, na aba e sob o campo com o cursor.

**Isolamento.** Cada sessão roda em uma worktree Git separada, então vários agentes podem trabalhar no mesmo repositório ao mesmo tempo sem tocar nos seus arquivos. Funciona até em uma pasta sem Git ou só com `git init`, sem criar commits na sua branch. Ao sair do CLI, o Sagyou valida todos os caminhos alterados (inclusive renames e symlinks) e arquiva o diff para revisão. Nada é aplicado ao projeto original automaticamente.

**Acesso aos seus dados por MCP.** O agente consulta e altera tarefas, projetos, notas, metas, finanças e memórias por um servidor MCP local, com credencial temporária limitada àquela sessão, ao projeto e ao perfil financeiro escolhidos.

**Acesso MCP externo.** Para um Claude Code fora das Sessões de código (como o Remote Control pelo celular), **Configurações → Acesso MCP externo** gera um token **sem prazo e com acesso total** — todos os projetos, todos os perfis financeiros e todas as ações; excluir, mexer em dinheiro e em tabelas ou perfis financeiros pede aprovação no PC ou no celular — e um comando `claude mcp add sagyou-externo …` pronto para copiar. O token aparece uma vez, só o hash fica no PC (fora do banco e do backup), **Gerar novo token** troca na hora e **Revogar** corta o acesso. Só funciona neste PC (`127.0.0.1`), com o Sagyou aberto. Com senha no app, o token para quando a tela bloqueia, a não ser que você ligue **Ler com o Sagyou bloqueado** (aí ele só lê; para escrever, desbloqueie no PC ou pelo celular). Para usar de longe, deixe o PC sem suspender.

Ao lançar ou editar uma transação, o agente também preenche os detalhes da fatura (item, valor, categoria e data da compra), a origem, a contraparte e a referência bancária. Valem as mesmas regras do app: a soma dos detalhes nunca passa do valor, e a edição entra na auditoria.

| Sem aprovação                                          | Pede sua aprovação                                   | Só você faz                         |
| ------------------------------------------------------ | ---------------------------------------------------- | ----------------------------------- |
| criar/editar projetos, colunas, tarefas, notas e metas | qualquer exclusão                                    | definir as pastas de código         |
| mover, concluir e reabrir tarefas, cronômetro          | lançamentos de dinheiro, diminuir o tempo gasto      | trocar a moeda de uma tabela        |
| editar e arquivar memórias                             | arquivar projeto, criar tabelas e perfis financeiros | escrever em outro perfil financeiro |

Aprovar uma ação de dados não aprova o patch de código.

**Configurando um projeto.** Edite o projeto (salvo) e, em **Caminhos de código**, clique em **Adicionar pasta** se quiser que o agente trabalhe no código. Também dá para abrir uma sessão vinculada ao projeto sem pasta de código: ela usa um espaço privado e mantém o projeto como padrão no MCP. A sessão geral continua disponível.

### Memória

Decisões, tradeoffs e contexto que os agentes gravam e consultam entre sessões. Na tela **Memória** você lista, fixa, restaura e apaga. Memórias pouco usadas são arquivadas com o tempo (nunca apagadas sozinhas); as fixadas ficam para sempre. Ao fim de cada sessão, um resumo curto do que aconteceu é salvo para a próxima.

> **Vindo de uma versão antiga?** O chat por API foi removido; a migração que copiava as conversas para `backups/pre-remocao-chat-<data>/` e apagava as chaves de API saiu do código na 1.15.0. Se você ainda está numa versão com o chat, abra antes a 1.14.x para a migração rodar. Detalhes em [`docs/data-migrations.md`](docs/data-migrations.md).

---

## Seus dados

Tudo fica no diretório de dados do app (`userData`):

| Caminho                  | Conteúdo                                                                  |
| ------------------------ | ------------------------------------------------------------------------- |
| `kanban.db`              | banco SQLite com todos os registros, memórias e o índice de busca         |
| `files/`, `task-images/` | anexos e imagens de tarefas                                               |
| `backups/`               | snapshots automáticos e de antes de cada importação                       |
| `agent-runs/`            | log e diff congelados de cada sessão de código (expiram em 24 horas)      |
| `ai-config.json`         | preferências dos agentes; sem chaves, fora dos backups                    |
| `password-security.json` | derivação da senha opcional (não a senha em si); fora dos backups         |
| `desktop-prefs.json`     | bandeja, bloqueio automático, o que fica recolhido nas sessões e o fundo do terminal deste computador; fora dos backups e do sync |
| `remote-control.json`    | controle remoto deste PC (celulares autorizados, chaves cifradas); fora dos backups e do sync |
| `sync-config.json`       | chave e token da sincronização, cifrados pelo sistema; fora dos backups |
| `mcp-external.json`      | hash do token MCP externo (nunca o token); fora dos backups e do sync |
| `logs/`                  | logs de diagnóstico por dia (14 dias), sem conteúdo seu; fora dos backups |

O Sagyou não envia nada a lugar nenhum por conta própria. Os CLIs de código são programas externos, com a própria conta e política de dados.

---

## Servidor de sincronização

A sincronização entre os PCs e o celular usa um servidor seu: um Worker da Cloudflare com um banco D1, no plano gratuito. O código fica em [`sync-server/`](sync-server/). O servidor só guarda lotes cifrados antes de sair do seu PC, ids opacos de aparelho e números; a chave nunca sai dos aparelhos.

Para publicar (precisa de uma conta Cloudflare e do Node):

```bash
cd sync-server
npm install                                   # instala o wrangler
npx wrangler login
npx wrangler d1 create sagyou-sync            # copie o database_id para o wrangler.toml
npx wrangler d1 execute sagyou-sync --remote --file schema.sql
npx wrangler secret put SETUP_TOKEN           # um segredo longo, usado só para registrar o primeiro aparelho
npx wrangler secret put TOTP_ENC_KEY          # 32 bytes aleatórios em base64url; guarde fora do repositório
npx wrangler deploy                           # mostra a URL do Worker
```

O `SETUP_TOKEN` registra o primeiro aparelho. Para recuperar um aparelho com o código de recuperação quando ainda há aparelhos ativos, também são exigidos a prova da chave e o código do autenticador. Os demais entram por convite, gerado num aparelho já pareado. O segredo `TOTP_ENC_KEY` deve ser uma chave nova de 32 bytes, codificada em base64url (por exemplo, gerada com `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`). Sem ele, o cadastro do autenticador não funciona.

O app traz este passo a passo, com os comandos para copiar, em **Como funciona → Sincronização e celular** (atalho em **Configurações → Sincronização → Como funciona a sincronização**).

Para parear, no app, em **Configurações → Sincronização**:

1. No primeiro PC, preencha a URL do Worker e o `SETUP_TOKEN` e clique em **Ativar**. Guarde o código de recuperação que aparece: ele é a única forma de recuperar a chave se você perder todos os aparelhos (em **Configurações → Sincronização → Perdi todos os aparelhos**, que troca os dados do PC pelos da nuvem com um backup antes; no celular, **Entrar com código de recuperação**).
2. Ainda no primeiro PC, cadastre o autenticador (Google Authenticator ou outro app TOTP) e guarde os códigos reserva. Ele é pedido para apagar os dados de um aparelho perdido.
3. Clique em **Parear novo aparelho** e digite o código do autenticador (ou um código reserva). Aparecem um texto e um QR que valem por 10 minutos. Um celular já pareado também gera esse código, em **Ajustes → Parear outro aparelho** (útil longe do PC).
4. No segundo PC, use **Entrar com código** e cole o texto. Se esse PC já tiver dados, escolha **Juntar** (fica tudo dos dois lados) ou **Substituir** (fica só o que está na nuvem, com um backup antes).

Quando a mesma coisa é editada em dois aparelhos sem conexão, a versão mais recente vale e a outra aparece em **Conflitos**. Abrir um conflito mostra só os campos que mudaram, em português e com o trecho diferente destacado, para escolher campo a campo o que fica (**Salvar escolha**) ou ficar com uma versão inteira. Escolher num aparelho (inclusive manter a versão atual) avisa os outros, e o mesmo conflito fecha sozinho neles na próxima sincronização. Uma dívida editada nos dois lados nunca muda sozinha: ela fica marcada como "conflito: escolha a versão" até você escolher.

### Controle remoto pelo celular

Com a sincronização ativa e a senha do Sagyou configurada, um celular autorizado controla o PC de casa (Windows): ver se ele está **Pronto**, ligar, desligar (com 60 s para cancelar), desbloquear e bloquear o Sagyou, instalar uma atualização e aprovar os cartões das Sessões de código. No PC, ligue **Configurações → Controle remoto**; no celular, **Ajustes → Controlar o PC → Pedir autorização** e confira o código de 6 dígitos nas duas telas. Longe do PC, **Estou longe do PC** autoriza com a senha do Sagyou e o autenticador (o pedido espera o PC por 1 hora); a senha vai selada para a chave do PC, que ele publica no seu Worker, e nenhum outro aparelho pareado consegue lê-la. A aba **PC** aparece no celular depois da autorização. Os servidores de Remote Control (`claude remote-control`, um por projeto) são do Sagyou: em **Configurações → Controle remoto → Servidores de Remote Control**, marque os projetos e **Iniciar com o Sagyou**; na primeira vez, **Ligar** abre o terminal do servidor nas Sessões de código para você responder às perguntas do Claude. Depois disso o celular liga e desliga cada um pela aba PC. Em caso de emergência, **Cortar acesso** na aba PC para o acesso MCP externo, encerra os servidores de Remote Control e bloqueia o Sagyou, com o PC ligado; **Restaurar acesso** volta, pelo celular (com o autenticador) ou no PC. Parear um aparelho novo também pede o código do autenticador. Os pedidos passam cifrados e assinados pelo seu Worker, valem 60 s e não podem ser repetidos.

Quem já publicou o Worker antes precisa aplicar o `schema.sql` de novo (ele só cria as tabelas novas) e publicar outra vez, sempre a partir de um clone atualizado (`git pull` antes): um `schema.sql` antigo roda sem erro e não cria nada. Na versão 1.7 (celular 0.4), atualize o Worker **junto** com os dois apps: o convite passa a pedir o autenticador e o pedido "Estou longe do PC" vale 1 hora. Na versão 1.9 (celular 0.5), de novo junto: a senha do "Estou longe do PC" passa a ir selada para a chave do PC, e o PC recusa a de um celular sem a atualização (o celular antigo mostra só que o PC recusou). Sem isso, o app avisa "Atualize o Worker para usar o controle remoto." e a sincronização continua normal:

```bash
cd sync-server
npx wrangler d1 execute sagyou-sync --remote --file schema.sql
npx wrangler deploy
```

**Notificações (opcional).** Para o celular receber os avisos do controle remoto — "PC pronto.", "Aprovação pendente no Sagyou.", "O PC não foi desligado.", "Servidor de Remote Control ligado.", "O servidor de Remote Control não subiu ou caiu.", "O PC parou de responder.", "Uma sessão de código terminou." e os de segurança ("Controle remoto suspenso por tentativas recusadas.", "Acesso remoto cortado.", "Um aparelho foi pareado ao seu sync.", "Um aparelho do seu sync foi revogado.") —, crie um projeto no [Firebase](https://console.firebase.google.com/) com um app Android de pacote `com.sagyou.mobile`, e então:

1. Baixe a chave de uma conta de serviço (Configurações do projeto → Contas de serviço → Gerar nova chave privada) e guarde-a no Worker: `npx wrangler secret put FCM_SERVICE_ACCOUNT` (cole o JSON inteiro).
2. Baixe o `google-services.json` do app Android e cadastre o conteúdo dele como o secret `GOOGLE_SERVICES_JSON` no ambiente `mobile-release` (veja App Android). Gere o APK de novo (o próximo release do celular, ou uma tag `mobile-v*`).

Sem esses dois, tudo funciona, só sem notificações. As notificações levam só esses textos fixos: o conteúdo dos cartões é lido no app, decifrado no celular. No celular, um sino no cabeçalho abre a tela **Notificações** (os cartões para aprovar e o histórico do aparelho) e **Ajustes → Notificações** leva às configurações do Android de cada categoria (PC e servidores, Sessões de código, Segurança), onde você silencia a que quiser.

Na versão 1.13 (celular 0.10), atualize o Worker **junto** com os dois apps (os mesmos dois comandos abaixo): o `schema.sql` cria a tabela `pc_watch` e o `wrangler deploy` publica o agendamento de 5 minutos que avisa "O PC parou de responder." (o PC desligado de propósito, pelo celular ou fechando o Sagyou, não dispara). Sem isso, só esse aviso deixa de existir.

**Ligar o PC desligado** exige um ESP32 na mesma rede, com Wake-on-LAN configurado no PC. Em **Configurações → Controle remoto → Token do ESP32**, gere o token e a chave para o `secrets.h` do firmware. O firmware está em [`firmware/esp32/`](firmware/esp32/) (PlatformIO; como gravar no README de lá), o contrato em [`docs/esp32-api.md`](docs/esp32-api.md), e `node sync-server/scripts/esp32-sim.mjs --url … --token … --key …` simula o ESP32 para testar sem o hardware.

---

## App Android

O app do celular (em [`apps/mobile/`](apps/mobile/)) entra na mesma sincronização como mais um aparelho. Ele tem tarefas (cada projeto com todas as colunas em seções e filtros de sprint, prioridade e tag; **Todas as tarefas**; **Próximas**; concluir só pela caixinha), hábitos, o **Financeiro** completo, notas dos projetos e busca (a lupa no cabeçalho); também resolve os próprios conflitos, pareia outro aparelho e, autorizado, controla o PC pela aba **PC** (veja Controle remoto pelo celular). Tudo funciona sem internet e sincroniza quando o app está aberto. Ele abre com biometria, ou com o PIN/padrão/senha do Android, e pede de novo depois de 5 minutos fora. Para usar, o Android precisa ter um bloqueio de tela configurado.

O visual segue o do PC (tema escuro ou claro, conforme o sistema). O botão **(+)** cria uma tarefa, um gasto, uma receita ou uma nota com um toque, já no último projeto ou tabela usado. Tarefas mostram primeiro o que vence hoje, e deslizar uma tarefa para a direita a conclui (com **Desfazer** por 5 segundos). Hábitos têm um botão **Hoje**, e Finanças abrem com o saldo, as entradas e as saídas do mês. O Financeiro tem as mesmas tabelas do PC, o **Consolidado** (um total por moeda, sem converter) e o mês escolhido no topo, em seis abas: **Lançamentos** (com filtros de tipo, categoria e busca, tela de detalhes, edição e exclusão), **Resumo** (entradas, saídas e gastos por categoria), **Dívidas** (criar e pagar), **Metas** (criar, editar, concluir e reabrir), **Compras** (listas e itens; marcar um item com preço lança o gasto) e **Rendimentos** (fontes e entradas do mês). Comprovantes, faturas com itens vinculados, transferências entre moedas e a edição de pagamentos de dívida continuam só no PC. O app respeita o tamanho de fonte do Android, o TalkBack e a opção **Remover animações**.

O APK é gerado pelo GitHub Actions e assinado com uma chave sua. Prepare uma vez:

```bash
# Gera a chave de assinatura (guarde o arquivo e as senhas fora do repositório)
keytool -genkeypair -v -keystore sagyou.jks -alias sagyou -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 sagyou.jks > sagyou.jks.b64       # no macOS: base64 -i sagyou.jks -o sagyou.jks.b64
```

Em **Settings → Environments** do repositório, crie o ambiente **`mobile-release`**. Limite-o à tag `mobile-v*` (regra do tipo **Tag**) e à branch `main` (regra do tipo **Branch**), em **Deployment branches and tags**, para que nenhuma execução a partir da `develop` ou de outra branch leia a chave, e marque você mesmo como revisor obrigatório: cada APK espera sua aprovação no Actions. Nesse ambiente, cadastre os secrets:

| Secret                      | Valor                          |
| --------------------------- | ------------------------------ |
| `ANDROID_KEYSTORE_BASE64`   | o conteúdo de `sagyou.jks.b64` |
| `ANDROID_KEYSTORE_PASSWORD` | a senha do keystore            |
| `ANDROID_KEY_ALIAS`         | `sagyou` (o alias usado acima) |
| `ANDROID_KEY_PASSWORD`      | a senha da chave               |
| `GOOGLE_SERVICES_JSON`      | opcional: o conteúdo do `google-services.json` do Firebase, para as notificações do controle remoto |

Depois, lance uma versão (veja abaixo) e baixe o APK do Release rascunho ou o artefato `sagyou-mobile-apk`. Com o ambiente limitado às tags e à `main`, o **Run workflow** manual a partir de outra branch não consegue assinar o APK. Para instalar, copie o `.apk` para o celular, abra-o e permita a instalação de apps dessa origem quando o Android pedir.

### Lançar uma versão do celular

O trabalho do dia a dia entra na branch `develop`; a `main` é o que foi lançado (fluxo completo em [`docs/workflow.md`](docs/workflow.md)).

1. Suba a versão do app (SemVer) num PR `chore/release-…` para a `develop`: `expo.version` e `android.versionCode` no `apps/mobile/app.json`, a versão no `apps/mobile/package.json` e no `package-lock.json`.
2. Abra o PR `develop → main` e faça o merge com **Create a merge commit**. O workflow **Auto release** vê a versão nova, gera o APK (aprove o ambiente `mobile-release` quando o Actions pedir) e só então cria a tag `mobile-vX.Y.Z` e um Release **rascunho** com `sagyou-mobile-X.Y.Z.apk`. O resumo do run diz, para cada app, o que lançou ou por que não lançou. Se ele falhar, **Re-run failed jobs** tenta de novo; também dá para empurrar a tag à mão (`git tag mobile-vX.Y.Z && git push origin mobile-vX.Y.Z`).
3. Confira o rascunho, troque a linha **"✍️ Antes de publicar"** por um resumo do que mudou no app (a lista abaixo dela já traz só os PRs que mexeram no celular) e publique-o, de preferência sem marcar "Latest" (que fica para o desktop; marcar por engano não quebra nada). O Release do desktop (versão do `apps/desktop/package.json`, tag `vX.Y.Z`) funciona igual, com os PRs do desktop e sem aprovação de ambiente; os dois podem sair do mesmo PR de release.

O celular procura uma versão nova ao abrir (no máximo uma vez por dia) e mostra a faixa **"Versão X.Y.Z disponível"**: **Baixar** abre o APK no navegador e o Android pede para instalar por cima, sem perder o pareamento; **Agora não** esconde aquela versão. Em **Ajustes → Versão do app** aparecem a versão instalada e o botão **Procurar atualização**.

> ⚠️ **Não perca o keystore.** Um APK assinado com outra chave não instala por cima do anterior: seria preciso desinstalar o app (e parear de novo).

Para parear, no PC, abra **Configurações → Sincronização → Parear novo aparelho** e digite o código do autenticador. No celular, toque em **Escanear QR** (ou cole o texto em **Colar código**). O celular baixa tudo da nuvem e passa a sincronizar. Conflitos detectados no celular se resolvem nele mesmo: **Ajustes → N conflitos** abre cada conflito campo a campo, igual ao PC (ou **Dispensar**, quando o item de origem foi apagado). Ao sair do app, o celular envia na hora o que estava esperando, em vez de deixar para a próxima abertura. **Ajustes → Como funciona a sincronização** (também no pareamento) explica quando cada aparelho sincroniza, como evitar conflitos e para que serve cada chave, com o mesmo texto do Como funciona do PC. Em **Ajustes**, **Desconectar este aparelho** apaga os dados do celular, que continuam na nuvem e nos PCs.

---

## Desenvolvimento

Requisitos: **Node 24** e **Python 3** (usado só no build para empacotar o leitor de documentos; o usuário final não precisa dele).

```bash
npm install
npm run dev          # app em modo desenvolvimento, com HMR
npm test             # testes de todos os workspaces
npm run typecheck    # TypeScript de todos os workspaces
npm run lint         # ESLint

npm run build:win    # instaladores
npm run build:mac
npm run build:linux
```

**Estrutura.** Monorepo com npm workspaces:

| Pasta | O que é |
| --- | --- |
| `apps/desktop/` | o app Electron: `src/main` (SQLite, IPC, terminais dos agentes, MCP, sync), `src/preload` (ponte IPC tipada) e `src/renderer/src` (React + Zustand) |
| `apps/mobile/` | o app Android (Expo, React Native) |
| `packages/core/` | o que os dois apps fazem igual: tipos, dinheiro, normalização e toda a sincronização |
| `sync-server/` | o Worker da Cloudflare (D1) |
| `firmware/esp32/` | o firmware do ESP32 (PlatformIO) e o ouvinte do Windows |
| `crates/` | o motor em Rust, **dormente**: nada no app o usa até ficar 1 para 1 com o TypeScript ([`crates/README.md`](crates/README.md)) |

**Stack.** Electron + electron-vite, React, TypeScript, Zustand, better-sqlite3, Tailwind CSS, dnd kit, D3 Force, decimal.js, SheetJS, node-pty + xterm.js e Vitest no desktop; Expo, React Native, expo-sqlite e Jest no celular; Cloudflare Workers + D1 no servidor.

### Contribuindo

Toda mudança segue **spec → plano → build → review → PR**, com aprovação humana na spec, no plano e no merge. Branches `feature/`, `fix/` ou `chore/`, commits em Conventional Commits, nunca direto na `main`. Quem usa Claude Code tem uma skill por etapa (`/sagyou-spec`, `/sagyou-plan`, `/sagyou-build`, `/sagyou-review`, `/sagyou-pr`, `/sagyou-fix`).

- [`docs/workflow.md`](docs/workflow.md): o fluxo completo
- [`GUIDE.md`](GUIDE.md): orientação para agentes de código
- [`CLAUDE.md`](CLAUDE.md): arquitetura detalhada e regras de dados
- [`docs/claude/`](docs/claude): o detalhe do Rust, do app Android e do sync/controle remoto do desktop, separado do `CLAUDE.md` para caber no limite de tamanho

---

## Licença

[Sagyou Noncommercial License](LICENSE): uso, modificação e redistribuição livres para fins **não comerciais**, mantendo a atribuição. Dependências de terceiros em [`THIRD-PARTY-LICENSES.md`](THIRD-PARTY-LICENSES.md).

## Agradecimentos

- [AI Memory](https://github.com/akitaonrails/ai-memory), de [Fabio Akita](https://github.com/akitaonrails), que inspirou a arquitetura de memória do Sagyou.
