# Plano de implementação: terminal com mais espaço, terminal comum e fundo transparente

Status: approved by Luis on 2026-12-09
Spec: docs/specs/2026-12-09-terminal-fleet.md
Branch: feature/terminal-fleet

**Objetivo:** entregar os cinco pedidos da task na tela Sessões de código do desktop.
**Arquitetura:** o terminal comum é um gerenciador de PTYs no main (`modules/terminal/`), com canais
`terminal:*` próprios, que reaproveita `startAgentPty` e o mapa de xterms (`liveTerminals`). O que
fica escondido e a transparência são preferências deste PC (`desktop-prefs.json`). A janela só é
criada transparente se o usuário ligar a opção.

Caminhos abaixo são relativos a `apps/desktop/`. Comandos rodam na raiz do repositório
(`npm install` uma vez na worktree antes da Task 1).

## Restrições Globais

- A tela nunca escolhe executável nem pasta livre: só `{ projectId, rootPath }`, resolvido no main.
- Canais `terminal:*` são registrados depois de `protectDataIpc`.
- Entrada e tamanho validados por `isAgentTerminalInput` e `isAgentTerminalSize`.
- Saída e comandos nunca vão para log, memória, backup, sync, MCP ou celular. Log só com id e código.
- Um xterm vivo por PTY até o exit; esconder painéis não recria terminal; sem `status()` por chunk.
- Máximo 10 terminais comuns: "Limite de 10 terminais abertos. Feche um para abrir outro."
- Outros textos: "Essa pasta não existe neste PC.", "Não foi possível abrir o terminal.", "Fechar
  este terminal? O que estiver rodando nele será encerrado.", "Um terminal comum deste PC. O que
  você rodar vale direto nos seus arquivos.", "Reinicie o Sagyou para aplicar."
- Opacidade: inteiro de 50 a 100, padrão 100. Transparência desligada por padrão; nunca no macOS.
- Sem dependência nova. Textos em pt-BR, rótulos acessíveis, `UI_DESIGN.md`.
- `appId`, `productName`, banco, backup e sync não mudam.

## Foco de Review

1. `desktop-prefs.json` antigo, ilegível ou com lixo nas chaves novas: padrões, e as quatro chaves
   antigas preservadas. Testado na Task 4.
2. A tela pede uma pasta que não é raiz ativa do projeto (ou de projeto arquivado): recusa e nenhum
   processo é criado. Testado na Task 2.
3. Sagyou bloqueado: `terminal:open` e `terminal:input` recusados; a tela de bloqueio é opaca mesmo
   com transparência. Testado nas Tasks 3 e 9.
4. Barras escondidas com uma sessão pedindo aprovação: o cartão continua visível e o botão diz
   quantas aguardam. Testado na Task 7.
5. Renderer recarregado com terminais abertos: as abas voltam por `terminal:list` e o conteúdo por
   `terminal:reconnect`. Testado nas Tasks 3 e 6.

### Task 1: protótipo da janela transparente (Windows e Linux)

**Arquivos:** Criar `scripts/transparency-check/` (`main.cjs`, `index.html`, `Dockerfile`, `run.sh`,
`README.md`).
**Produz:** o veredito por plataforma que libera as Tasks 8 e 9.

- [ ] Passo 1: `main.cjs` abre uma janela com as mesmas opções de `handlers/window.ts` (frameless,
  1280×800, mínimo 900×600) mais `transparent: true` e `backgroundColor: '#00000000'`, com um
  cabeçalho opaco arrastável e uma área de alpha 0,5. Imprime em JSON o resultado de
  `maximize`/`unmaximize`/`minimize`/`restore`/`setBounds`.
- [ ] Passo 2: Linux em Docker (`node:22-bookworm`, Electron 39.8.10, Xvfb, openbox, picom): fundo
  da tela vermelho puro; `run.sh` confere por captura que um pixel da área transparente tem o
  vermelho misturado, arrasta a borda direita com `xdotool` e confere que a largura mudou; com `wmctrl`, confere que a
  janela aceita ocupar metade da tela (o openbox não tem gesto de encaixe; registrar essa limitação).
- [ ] Passo 3: Windows neste PC: rodar `main.cjs`, capturar a tela e pedir ao Luis um minuto para
  arrastar as bordas, encaixar na lateral e maximizar. Não mover o mouse dele por script.
- [ ] Passo 4: registrar o veredito no `README.md` do script. Se uma plataforma falhar: voltar este
  plano para `draft`, mostrar o resultado e propor a alternativa da spec (acrílico no Windows).
- [ ] Passo 5: commit `chore(terminal-fleet): protótipo de janela transparente`

Enquanto o Luis não testa, as Tasks 2 a 7 seguem; só 8 e 9 esperam o veredito.

### Task 2: gerenciador de terminais comuns (main)

**Arquivos:** Criar `src/main/modules/terminal/shell-terminals.ts` /
Teste `src/main/__tests__/shell-terminals.test.ts`
**Consome:** `startAgentPty`, `AgentPtySpawner` (`modules/agent/agent-pty.ts`);
`resolveAgentSessionRoot` (`modules/agent/agent-session-root.ts`), chamada **só** com `rootPath` não
vazio (com ele vazio ela devolveria o espaço privado; `userDataDir: ''` não é usado nesse caminho).
**Produz:**
```ts
export const MAX_SHELL_TERMINALS = 10
export interface ShellTerminalView { id: string; number: number; folder: string; startedAt: number }
export type ShellOpenResult =
  | { success: true; terminal: ShellTerminalView }
  | { success: false; error: string }
export function resolveShellCommand(platform: NodeJS.Platform, env: NodeJS.ProcessEnv,
  exists: (path: string) => boolean): { command: string; args: string[] }
export function shellEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv
export function createShellTerminals(deps: ShellTerminalsDeps): ShellTerminals
// ShellTerminals: list(), open({ projectId, rootPath }), input(id, data), resize(id, cols, rows),
//                 snapshot(id), close(id), closeAll()
```
`ShellTerminalsDeps`: `homeDir`, `platform`, `env`, `findProject(id)`, `isDirectory(path)`,
`spawner`, `now`, `newId`, `onOutput(id, chunk)`, `onExit(id, code)`, `onChanged()`, `log`.

- [ ] Passo 1: testes que falham:
  - Windows com `pwsh.exe` no `PATH` → `pwsh.exe ['-NoLogo']`; sem ele → `powershell.exe`
    `['-NoLogo']`. Linux com `SHELL=/usr/bin/zsh` → ele, `[]`; sem `SHELL` → `/bin/bash`.
  - `shellEnv` remove `SAGYOU_*` e `ELECTRON_*` e mantém `PATH`.
  - `{ projectId: null, rootPath: '' }` → cwd = pasta do usuário; raiz ativa → cwd = ela;
    `{ projectId: 'x', rootPath: '' }` → recusado.
  - raiz inativa, projeto arquivado ou inexistente, `projectId: null` com `rootPath`, tipos errados
    → `success: false` e o spawner **não** é chamado.
  - pasta inexistente → "Essa pasta não existe neste PC."; spawner lança → "Não foi possível abrir
    o terminal."; o 11º → texto do limite.
  - numeração usa o menor número livre; `snapshot` guarda só os últimos 8000 caracteres; exit remove
    da lista e chama `onExit`; `closeAll` mata todos; `log` nunca recebe saída nem entrada.
- [ ] Passo 2: `npm test -w sagyou -- src/main/__tests__/shell-terminals.test.ts`. Esperado: FALHA
  porque o módulo não existe.
- [ ] Passo 3: implementar. Ids `shell:<uuid>`.
- [ ] Passo 4: mesmo comando. Esperado: PASSA
- [ ] Passo 5: commit `feat(terminal-fleet): gerenciador de terminais comuns`

### Task 3: IPC, preload, bloqueio e encerramento

**Arquivos:** Criar `src/main/handlers/shell-terminals.ts` / Modificar `src/main/index.ts`,
`src/preload/index.ts` / Teste `src/main/__tests__/shell-terminals-handlers.test.ts`,
`src/main/__tests__/handlers.test.ts`
**Produz:** `registerShellTerminalHandlers(ipcMain, manager)`; `window.electronAPI.terminals` com
`list()`, `open(request)`, `input(id, data)`, `resize(id, cols, rows)`, `reconnect(id)`, `close(id)`,
`onOutput`, `onExit`, `onChanged`. Canais `terminal:list/open/input/resize/reconnect/close` e
`terminal:output/exit/changed`.

- [ ] Passo 1: testes que falham: id sem prefixo `shell:`, entrada acima de 8000 e tamanho fora dos
  limites recusados; canais registrados atrás do desbloqueio (como o teste `rc-server:*` de
  `handlers.test.ts`); `before-quit` chama `closeAll`.
- [ ] Passo 2: `npm test -w sagyou -- src/main/__tests__/shell-terminals-handlers.test.ts
  src/main/__tests__/handlers.test.ts`. Esperado: FALHA (canais inexistentes).
- [ ] Passo 3: implementar. Registro junto de `registerRcServerHandlers`; `findProject` lê o banco e
  ignora arquivados; `closeAll()` no `before-quit`, ao lado de `rcManager?.stopAll('quit')`.
- [ ] Passo 4: mesmos testes e `npm run typecheck`. Esperado: PASSA
- [ ] Passo 5: commit `feat(terminal-fleet): canais do terminal comum`

### Task 4: preferências deste PC

**Arquivos:** Modificar `src/main/modules/desktop/desktop-prefs.ts`, `src/main/index.ts`
(`desktop:prefs:set`), `src/preload/index.ts` / Teste `src/main/__tests__/desktop-prefs.test.ts`
**Produz:** em `DesktopPrefs`:
`fleetHidden: { sidebar: boolean; tabs: boolean; details: boolean }` (padrão tudo `false`),
`terminalTransparency: boolean` (`false`), `terminalOpacity: number` (`100`).
Em `DesktopPrefsView`: `terminalTransparencySupported` (constante `TRANSPARENCY_PLATFORMS =
['win32', 'linux']`; o veredito da Task 1 pode tirar uma plataforma da lista) e `terminalTransparencyActive` (valor com que a janela atual foi criada).

- [ ] Passo 1: testes que falham: arquivo antigo mantém as quatro chaves e ganha os padrões;
  `terminalOpacity` 49, 101, `'80'`, 70.5 → 100; 50 e 100 aceitos; `fleetHidden` parcial ou
  não-objeto → `false` no que faltar; gravar uma chave não apaga as outras.
- [ ] Passo 2: `npm test -w sagyou -- src/main/__tests__/desktop-prefs.test.ts`. Esperado: FALHA
- [ ] Passo 3: implementar; `desktop:prefs:set` passa a aceitar as três chaves.
- [ ] Passo 4: mesmo comando. Esperado: PASSA
- [ ] Passo 5: commit `feat(terminal-fleet): preferências de layout e transparência`

### Task 5: visual de terminal Linux

**Arquivos:** Modificar `src/renderer/src/components/ai/liveTerminals.ts`, `AgentTerminal.tsx`
(`InteractiveTerminal`), `fleet/ServerTerminal.tsx`, `index.css` / Teste
`src/renderer/src/__tests__/components/AgentTerminal.test.tsx`
**Produz:** `reconnect` de `liveTerminals` aceita `shell:` (via `terminals.reconnect`) e o mapa ouve
`terminals.onOutput/onExit`.

Valores: fonte `"JetBrains Mono", "Ubuntu Mono", "DejaVu Sans Mono", "Liberation Mono",
"Cascadia Mono", Consolas, monospace`; 13 px; `lineHeight` 1.2; fundo `#101014`, texto e cursor
`#d3d7cf`, seleção `#4a4a55`; ANSI Tango `#2e3436 #cc0000 #4e9a06 #c4a000 #3465a4 #75507b #06989a
#d3d7cf` e brilhantes `#555753 #ef2929 #8ae234 #fce94f #729fcf #ad7fa8 #34e2e2 #eeeeec`.

- [ ] Passo 1: testes que falham: as opções acima chegam ao `Terminal`; `Ctrl+Shift+C` copia a
  seleção e não vai ao PTY; `Ctrl+C` vai; `Ctrl+Shift+F` não vai ao PTY; não existe a barra com as
  três bolinhas; há um botão "Copiar" que copia a seleção e, sem ela, todo o conteúdo do xterm (decisão do
  construtor, igual nos três tipos de terminal); id `shell:` pede o buffer a `terminals.reconnect`,
  recebe saída e é descartado no exit.
- [ ] Passo 2: `npm test -w sagyou -- src/renderer/src/__tests__/components/AgentTerminal.test.tsx`.
  Esperado: FALHA
- [ ] Passo 3: implementar. Atalhos por `attachCustomKeyEventHandler`. Terminal sem moldura, margem
  ou cantos; "Copiar" sobreposto no canto. A área do terminal usa a classe própria
  `.terminal-surface` (escura nos dois temas: as regras do tema claro em `index.css` não a pegam).
  `LogTerminal` fica como está.
- [ ] Passo 4: mesmo comando. Esperado: PASSA
- [ ] Passo 5: commit `feat(terminal-fleet): terminal sem moldura, fonte e cores do Linux`

### Task 6: terminal comum na tela

**Arquivos:** Criar `components/ai/fleet/useShellTerminals.ts`, `fleet/ShellTerminal.tsx` /
Modificar `fleet/NewSessionPanel.tsx`, `fleet/SessionTabs.tsx`, `FleetView.tsx` (todos em
`src/renderer/src/`) / Teste `__tests__/components/NewSessionPanel.test.tsx`,
`FleetView.test.tsx`, `SessionTabs.test.tsx`
**Consome:** `window.electronAPI.terminals` (Task 3).
**Produz:** `SessionItem.kind` ganha `'shell'` (chave = o id `shell:<uuid>`).

- [ ] Passo 1: testes que falham: seletor "Agente" (padrão) / "Terminal"; em Terminal há "Começar
  em" com "Minha pasta de usuário" e "<projeto> — <pasta>" só de raízes ativas de projetos não
  arquivados, e o botão "Abrir terminal"; abrir seleciona a aba "Terminal 1" com a pasta embaixo;
  erro do main aparece em `role="alert"`; "Fechar terminal" pede confirmação com o texto da spec;
  terminais já abertos aparecem ao montar; a seleção cai numa aba `shell` quando não há sessão de
  agente; o número da barra lateral não conta terminais.
- [ ] Passo 2: `npm test -w sagyou -- src/renderer/src/__tests__/components/`. Esperado: FALHA
- [ ] Passo 3: implementar. O botão das abas continua "Nova sessão".
- [ ] Passo 4: mesmo comando. Esperado: PASSA
- [ ] Passo 5: commit `feat(terminal-fleet): abrir terminal comum nas Sessões de código`

### Task 7: esconder barras e cabeçalho de uma linha

**Arquivos:** Criar `components/ai/fleet/fleetLayout.ts` (store Zustand próprio, fora do store do
kanban) / Modificar `App.tsx`, `FleetView.tsx`, `fleet/SessionTabs.tsx`, `fleet/Workspaces.tsx`,
`fleet/ServerTerminal.tsx`, `fleet/ShellTerminal.tsx` (cabeçalho de uma linha nos três) / Teste `__tests__/components/FleetLayout.test.tsx`
**Produz:** `useFleetLayout()`: `{ hidden, load(), toggle(part: 'sidebar'|'tabs'|'details'),
toggleAll() }`, salvando por `desktop.setPrefs({ fleetHidden })`.

- [ ] Passo 1: testes que falham: botões "Barra do app", "Abas", "Detalhes" com `aria-pressed`;
  `Ctrl+Shift+F` esconde as três e o cabeçalho, de novo mostra tudo; `Escape` não muda nada; com
  abas escondidas há "Mostrar barras", e "Mostrar barras · 1 aguardando" com uma aprovação; o cartão
  de aprovação continua na tela; a barra do app aparece em outras telas; a escolha é salva e relida;
  alternar não descarta o xterm.
- [ ] Passo 2: `npm test -w sagyou -- src/renderer/src/__tests__/components/FleetLayout.test.tsx`.
  Esperado: FALHA
- [ ] Passo 3: implementar. O cabeçalho some sempre que as três partes estão escondidas, pelo atalho
  ou uma a uma, sem chave própria; "Mostrar barras" mostra tudo (decisões do construtor). Na tela
  "Nova sessão" as barras aparecem sempre (não há terminal para
  ampliar) (decisão do construtor). O atalho só vale na tela Sessões de código.
- [ ] Passo 4: mesmo comando. Esperado: PASSA
- [ ] Passo 5: commit `feat(terminal-fleet): esconder barras e cabeçalho compacto`

Mudança pedida pelo Luis durante o build (depois da Task 7): cada barra se fecha por um botão nela
mesma (`HideTabsButton`, `SidebarRail`, `onHide` na `Sidebar`, botão no `Inspector`); o grupo de três
botões nas abas saiu. Teste em `SidebarHide.test.tsx` e `FleetLayout.test.tsx`.

### Task 8: janela transparente e reinício seguro (depende da Task 1)

**Arquivos:** Criar `src/main/modules/desktop/relaunch.ts` / Modificar `handlers/window.ts`,
`index.ts`, `src/preload/index.ts` / Teste `src/main/__tests__/relaunch.test.ts`,
`window-close.test.ts`
**Produz:** `createManagedWindow({ transparent?: boolean })`; canal `desktop:relaunch` →
`{ success: boolean; error?: string }`; `window.electronAPI.desktop.relaunch()`.

- [ ] Passo 1: testes que falham: sem a opção, o `BrowserWindow` recebe exatamente as opções de
  hoje; com ela, `transparent: true` e `backgroundColor: '#00000000'`; preferência ligada em
  `darwin` não torna a janela transparente; o reinício para os cronômetros das runs, salva, libera o
  fechamento, relança sem `--hidden` e sai, nesta ordem; se salvar falhar, não reinicia, devolve a
  tela e o erro "Não foi possível salvar. O Sagyou não foi reiniciado.".
- [ ] Passo 2: `npm test -w sagyou -- src/main/__tests__/relaunch.test.ts
  src/main/__tests__/window-close.test.ts`. Esperado: FALHA
- [ ] Passo 3: implementar, na mesma ordem de `update:install`. No AppImage, relançar com
  `execPath: process.env.APPIMAGE` (como `index.ts` já faz), com um teste para isso.
- [ ] Passo 4: mesmo comando. Esperado: PASSA
- [ ] Passo 5: commit `feat(terminal-fleet): janela transparente opcional`

### Task 9: opção em Aparência e fundo transparente

**Arquivos:** Criar `components/settings/TerminalAppearance.tsx`, `hooks/useTerminalAppearance.ts`
/ Modificar `views/SettingsView.tsx`, `App.tsx`, `liveTerminals.ts`, `index.css` / Teste
`__tests__/components/TerminalAppearance.test.tsx`
**Consome:** `DesktopPrefsView` (Task 4), `desktop.relaunch()` (Task 8).

- [ ] Passo 1: testes que falham: chave "Fundo transparente no terminal" e controle "Opacidade do
  fundo" (50–100) só quando suportado; no Linux, a nota "Depende do seu ambiente gráfico.";
  mudar a chave mostra "Reinicie o Sagyou para aplicar." com "Reiniciar agora" e "Depois"; com
  coisas rodando, confirma "Reiniciar vai encerrar o que está rodando: 2 sessões de agente, 1
  terminal. Continuar?" (zeros omitidos, singular/plural); o controle muda `--terminal-alpha` na
  hora; só a tela Sessões de código fica vazada; bloqueado ou em outra tela, tudo opaco; xterm usa
  `allowTransparency` e fundo `#10101400` só quando ativo.
- [ ] Passo 2: `npm test -w sagyou -- src/renderer/src/__tests__/components/TerminalAppearance.test.tsx`.
  Esperado: FALHA
- [ ] Passo 3: implementar. O alpha é pintado por `.terminal-surface` (CSS), não pelo xterm, para
  mudar ao vivo sem recriar terminal e manter o texto opaco. Os ancestrais do terminal só perdem o
  fundo sob `html[data-see-through='true']`; abas, cabeçalho, inspetor e cartões pintam o próprio.
- [ ] Passo 4: mesmo comando. Esperado: PASSA
- [ ] Passo 5: commit `feat(terminal-fleet): transparência do fundo do terminal`

### Task 10: documentação, verificação e PR

**Arquivos:** Modificar `CLAUDE.md` (Fleet, canais IPC, `userData`), `GUIDE.md`, `README.md`,
`src/renderer/src/guide/content.ts` (artigo das sessões de código).

- [ ] Passo 1: atualizar os quatro textos.
- [ ] Passo 2: `npm run typecheck`, `npm run lint`, `npm test` (todos os workspaces). Registrar
  quantos passaram e falharam.
- [ ] Passo 3: rodar o app com `--user-data-dir` temporário (nunca os dados reais) e conferir:
  abrir terminal, rodar um comando, esconder/mostrar, visual, transparência ligada e desligada,
  bloqueio. Repetir o essencial no Linux em Docker.
- [ ] Passo 4: commit `docs(terminal-fleet): guia e README`; seguir para `sagyou-review` e
  `sagyou-pr`.

---

## Tasks acrescentadas (lado a lado e contexto ao vivo)

Ordem de execução: 11, 12, 13, 14; depois 8 e 9 (esperam o teste de transparência) e por último 10.

Foco de Review destas tasks:

6. Barras escondidas ou lado a lado com uma aprovação pendente num painel que não é o ativo: o
   cartão continua visível no painel dele. Testado na Task 12.
7. Atalhos de painel com o lado a lado **desligado**: `Alt`+setas e `Ctrl+Shift+Enter` vão para o
   programa do terminal. Testado na Task 12.
8. Registro do CLI ausente, truncado no meio de uma linha ou de formato desconhecido: "não
   informado", sem erro e sem conteúdo vazando. Testado na Task 14.

### Task 11: regras da grade e a preferência

**Arquivos:** Criar `src/renderer/src/components/ai/fleet/tiling.ts` / Modificar
`src/main/modules/desktop/desktop-prefs.ts`, `src/main/index.ts` (`desktop:prefs:set`),
`src/preload/index.ts`, `fleet/fleetLayout.ts` / Teste `__tests__/utils/tiling.test.ts`,
`src/main/__tests__/desktop-prefs.test.ts`
**Produz:**
```ts
export const MAX_PANES = 6
export interface Tile { column: number; row: number; rowSpan: 1 | 2 }
export function tileLayout(count: number): { columns: number; rows: number; tiles: Tile[] }
export function visiblePanes(keys: string[], active: string, previous: string[]): string[]
export type Direction = 'left' | 'right' | 'up' | 'down'
export function neighbor(tiles: Tile[], from: number, direction: Direction): number
```
`DesktopPrefs.fleetTiled: boolean` (padrão `false`); `useFleetLayout` ganha `tiled`, `toggleTiled()`.

- [ ] Passo 1: testes que falham: 1 → 1×1; 2 → 2×1; 3 → primeiro com `rowSpan` 2 à esquerda; 4 →
  2×2; 5 → 3×2 com o primeiro em 2 linhas; 6 → 3×2. `visiblePanes` mostra todos até 6; com 7, o
  ativo entra no lugar do ativo anterior e a ordem dos outros não muda. `neighbor` fica parado na
  borda. `fleetTiled` ausente ou não booleano → `false`.
- [ ] Passo 2: `npm test -w sagyou -- tiling desktop-prefs`. Esperado: FALHA
- [ ] Passo 3: implementar.
- [ ] Passo 4: mesmo comando. Esperado: PASSA
- [ ] Passo 5: commit `feat(terminal-fleet): regras da grade de terminais`

### Task 12: lado a lado na tela

**Arquivos:** Criar `fleet/TiledWorkspace.tsx` / Modificar `FleetView.tsx`, `fleet/Workspaces.tsx`,
`fleet/LayoutControls.tsx` (botão "Lado a lado"), `AgentTerminal.tsx` (prop `focused`),
`liveTerminals.ts` (atalhos) / Teste `__tests__/components/FleetTiled.test.tsx`,
`AgentTerminal.test.tsx`
**Consome:** Task 11; `AttentionPanel`, `Inspector`, `InteractiveTerminal`, `useShellTerminals`.

- [ ] Passo 1: testes que falham: botão "Lado a lado" com `aria-pressed`, só com 2 ou mais sessões
  de agente/terminal; ligado, um painel por sessão com nome e × só nos terminais comuns (mesma
  confirmação); clicar ou focar um painel o torna ativo e o inspetor segue a sessão de agente ativa;
  `Alt`+setas muda o ativo; `Ctrl+Shift+Enter` chama `terminals.open({projectId: null, rootPath:
  ''})`; `Ctrl+Shift+M` amplia e volta; aprovação aparece dentro do painel dela; com tudo escondido
  as linhas dos painéis somem; aba de servidor aparece sozinha; desligado, os atalhos vão para o PTY.
- [ ] Passo 2: `npm test -w sagyou -- FleetTiled AgentTerminal`. Esperado: FALHA
- [ ] Passo 3: implementar com CSS grid, `gap` de 8 px, borda `#a080f0` (2 px) no ativo e `#2b2b31`
  nos outros. Cada painel é montado com `key` da sessão, então mudar a grade não recria o xterm.
- [ ] Passo 4: mesmo comando. Esperado: PASSA
- [ ] Passo 5: commit `feat(terminal-fleet): terminais lado a lado`

### Task 13: prompt colorido no Windows

**Arquivos:** Modificar `src/main/modules/terminal/shell-terminals.ts` / Teste
`src/main/__tests__/shell-terminals.test.ts`

- [ ] Passo 1: testes que falham: no Windows os argumentos são `-NoLogo -NoExit -Command <script>`;
  o script só define `prompt` quando o atual é o padrão do PowerShell (contém a linha padrão
  `"PS $($executionContext...`); não usa aspas duplas fora dessa comparação; no Linux, `[]`.
- [ ] Passo 2: `npm test -w sagyou -- shell-terminals`. Esperado: FALHA
- [ ] Passo 3: implementar `PROMPT_SCRIPT`: `[usuario@pc pasta]$ ` (usuário e pc em verde, pasta em
  azul, `~` na pasta do usuário), por sequências ANSI.
- [ ] Passo 4: mesmo comando; e no app real, conferir o prompt e que um `prompt` próprio é mantido.
- [ ] Passo 5: commit `feat(terminal-fleet): prompt colorido no terminal comum`

### Task 14: contexto ao vivo

**Arquivos:** Criar `src/main/modules/agent/harness-context.ts` / Modificar
`modules/agent/harness-model.ts` (exportar a busca do registro), `src/main/index.ts`,
`src/preload/index.ts`, `fleet/Inspector.tsx` / Teste `src/main/__tests__/harness-context.test.ts`,
`__tests__/components/Inspector.test.tsx`
**Produz:** canal `ai:code-agent:context` (atrás do desbloqueio) →
```ts
export interface HarnessContext {
  instructions: string[]          // caminhos de `instructions.files[].path`
  mdRead: string[]                // `Read.file_path` terminado em .md, sem repetir
  skillsAvailable: number | null  // `skill_listing.skillCount`
  skillsUsed: string[]            // `Skill.skill`
  mcpServers: { name: string; calls: number }[]  // de `mcp__<servidor>__<tool>`
}
export type HarnessContextResult =
  | { support: 'full'; context: HarnessContext | null }
  | { support: 'model-only' }     // Codex
  | { support: 'none' }
```

- [ ] Passo 1: testes que falham, com um registro inventado no formato conferido em 2026-12-09:
  cada campo é extraído; linha partida no fim é lida na próxima passada (leitura por posição, sem
  reler o arquivo todo); JSON inválido é pulado; o resultado não contém `content`, texto de mensagem
  nem argumentos; caminhos dentro do worktree saem relativos e na pasta do usuário com `~`; Codex →
  `model-only`; OpenCode → `none`; sem arquivo → `context: null`. Tela: linhas "Instruções
  carregadas", "Markdown lidos", "Skills", "MCP" e os textos "aguardando a primeira resposta",
  "O Codex não registra isso de forma legível.", "não informado pelo harness"; consulta a cada 3 s
  só com o painel montado.
- [ ] Passo 2: `npm test -w sagyou -- harness-context Inspector`. Esperado: FALHA
- [ ] Passo 3: implementar. Nada é gravado nem registrado em log.
- [ ] Passo 4: mesmo comando e `npm run typecheck`. Esperado: PASSA
- [ ] Passo 5: commit `feat(terminal-fleet): contexto ao vivo da sessão de agente`

---

## Mudança pedida pelo Luis depois da Task 14

Poucos botões (só o + nas abas, × na aba do terminal) e lado a lado **arrastando**. Substitui a grade
automática das Tasks 11 e 12: `tiling.ts` virou uma árvore de divisões (`splitPane`, `removePane`,
`prune`, `paneRects`, `neighbor`, `edgeAt`), há `DropArea.tsx`, e a preferência `fleetTiled` saiu.
Testes em `utils/tiling.test.ts` e `components/FleetTiled.test.tsx`.

