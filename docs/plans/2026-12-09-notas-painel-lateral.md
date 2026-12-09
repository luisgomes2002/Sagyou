# Plano de implementação: Notas em painel lateral

Status: approved by Luis on 2026-12-09
Spec: docs/specs/2026-12-09-notas-painel-lateral.md
Branch: feature/notas-painel-lateral

**Objetivo:** abrir o editor de uma nota comum do Canvas num painel à esquerda (30–50% da área do Canvas), com o canvas utilizável ao lado, salvamento automático e Conexões numa gaveta.

**Arquitetura:** o `NoteModal` (camada `fixed` por cima de tudo) é substituído por três peças dentro do `CanvasView`: `NoteEditorPanel` (texto, cor, borda, Concluída, salvamento automático), `NoteLinksDrawer` (as Conexões) e `NotePanelDivider` (largura). O `CanvasView` vira uma linha flex: painel + área do canvas (o `containerRef` e a matemática de zoom/posição continuam na área do canvas). Contas puras (largura, janela estreita) ficam em `utils/notePanel.ts`. Um registro `services/pendingEdits.ts`, chamado no começo de `_flushPersist`, garante que o texto ainda não gravado entre nos caminhos de bloqueio, fechamento e salvamento da store.

## Restrições Globais

- Todos os caminhos de `src/` abaixo são relativos a `apps/desktop/src/renderer/src/`, salvo `packages/core/...`. O pacote do desktop se chama `sagyou`.
- **Testes só no CI** (regra de Luis; `CLAUDE.md`): escreva o teste antes da implementação, mas a confirmação "falha" e "passa" vem do CI (`npm test -w sagyou -- <arquivo>` é o comando que o CI roda), numa rodada por grupo de tasks. Nada de `npm test`, `typecheck` ou `lint` locais; push só quando Luis pedir para entregar.
- Largura do painel: fração da área do Canvas, **mín. 0,30, máx. 0,50, padrão 0,50**; teclado ±**0,05**; janela estreita: área do Canvas **< 900 px** → painel ocupa a área inteira.
- Salvamento automático: **1500 ms** depois da última alteração; indicador "Salvando…" → "Salvo".
- Textos exatos (pt-BR): região "Editor da nota"; botão "Fechar"; "Salvando…"; "Salvo"; faixa "Conexões"; divisor "Redimensionar o painel da nota"; placeholder "Escreva o conteúdo da nota...".
- `notePanelWidth` é opcional em `UiPreferences`; ausente = 0,5; valor fora de 0,3–0,5 ou que não seja número finito é **descartado** (vira o padrão), não limitado.
- Formato das notas, SQLite, backup e sync não mudam. Blocos de texto (`type: 'text'`) não mudam: edição inline em `StickyNoteCard`.
- `UI_DESIGN.md`/regras de Luis: cores sólidas, sem opacidade baixa como preenchimento, sem neon, sem `animate-pulse`, sem brilho colorido novo. Os controles de cor/borda são portados como estão.
- ⚠️ Nada de lógica nova em `NoteModal.tsx`: ele é removido na Task 7.
- **Decisões do construtor (plano):** (1) só o **texto** é rascunho local com espera de 1500 ms; cor, borda, Concluída e vínculos são gravados **na hora** a partir da nota atual da store (nunca de um rascunho antigo), e cada gravação envia só o campo que mudou; assim conectar ou desconectar notas no canvas com o painel aberto não é desfeito por um salvamento automático. (2) A busca global (Ctrl+K) continua remontando o `CanvasView` (`key={searchSerial}`, como hoje): o painel aberto grava o texto pendente no desmonte e fecha, e zoom e posição seguem a regra atual da busca (centralizar no resultado); a Decisão 3 da spec vale para abrir e trocar de nota, não para a busca. (3) Cada card de nota comum ganha `tabIndex={-1}` para poder receber o foco ao fechar o painel. (4) Ao importar um backup cujo `uiPreferences` não traz um `notePanelWidth` válido, a largura local é mantida.

## Foco de Review

1. **Tecla perdida.** Digitar e, em seguida, trocar de nota, fechar (botão e Escape), sair do Canvas ou trocar de projeto, bloquear o Sagyou ou fechar o app: o texto digitado é gravado nos cinco caminhos. Esperado: nenhum caractere se perde. Testado nas Tasks 3, 4 e 7.
2. **Gravação sobrescrevendo dado que o painel não mostra.** Cada gravação do painel envia só o campo que o usuário mudou nele (`content`, ou `color`, `borderStyle`, `taskIds`, `connections`, `goalIds`, `completedAt`). Posição, tamanho, fonte e imagens (inclusive se a nota foi movida com o painel aberto) e vínculos criados ou removidos arrastando no canvas não podem ser desfeitos por um salvamento automático, e `completedAt` não pode ser renovado a cada gravação. Esperado: editar o texto depois de conectar duas notas no canvas envia só `{ content }`; o `completedAt` existente é mantido. Testado nas Tasks 4, 5 e 7.
3. **Preferência de largura inválida ou de backup antigo.** `notePanelWidth` ausente, `0.2`, `0.9`, `NaN`, texto ou `null` → padrão 0,5; um valor válido sobrevive a salvar e carregar; um backup sem o campo não muda nada. Testado na Task 1.
4. **Nota que some com o painel aberto** (apagada no canvas, ou removida por outro aparelho via sync) enquanto há texto pendente. Esperado: o painel fecha e a nota não é recriada (`updateNote` de id inexistente não faz nada). Testado nas Tasks 3 e 7.
5. **Canvas ao lado continua certo.** Zoom e posição não mudam ao abrir ou fechar; duplo clique cria a nota no ponto clicado mesmo com o container deslocado (contas usam o retângulo da área do canvas, não da janela); os guardas `noteModalIdRef` que bloqueavam roda/arrastar/duplo clique saem; em janela estreita o canvas fica escondido mas montado. Testado na Task 7.

### Task 1: Preferência `notePanelWidth` no core

**Arquivos:** Modificar `packages/core/src/types.ts`; Modificar `src/store/slices/backup.ts` (importação, ~linha 252); Criar `packages/core/src/__tests__/ui-preferences.test.ts`; Criar `src/__tests__/store/notePanelWidth.test.ts`.
**Interfaces:** Produz: `UiPreferences.notePanelWidth?: number`; `NOTE_PANEL_MIN_WIDTH = 0.3`, `NOTE_PANEL_MAX_WIDTH = 0.5`; `normalizeUiPreferences` preserva só um valor finito dentro da faixa.
- [ ] Passo 1: teste no core — sem o campo não há chave `notePanelWidth` no resultado e `DEFAULT_UI_PREFERENCES` é igual ao de hoje; `0.4` e as bordas `0.3`/`0.5` são mantidos; `0.2`, `0.9`, `NaN`, `Infinity`, `'0.4'`, `null` e objeto são descartados; os quatro campos antigos seguem como hoje. Teste na store (mesmo padrão de mock de `ElectronStorage` de `__tests__/store/kanban.test.ts`): `setUiPreferences({ ...atual, notePanelWidth: 0.4 })` e `_flushPersist()` → `storage.save` recebe `uiPreferences.notePanelWidth === 0.4`; `loadData` com `uiPreferences` salvo mantém o valor; sem o campo, fica indefinido. Importação de backup: um backup com `uiPreferences` sem `notePanelWidth` (ou com valor inválido) mantém a largura local (ex.: 0,4); um com `notePanelWidth: 0.35` aplica 0,35; um backup sem `uiPreferences` mantém tudo como hoje.
- [ ] Passo 2: rode no CI `npm test -w sagyou -- src/__tests__/store/notePanelWidth.test.ts` e `npm test -w @sagyou/core -- src/__tests__/ui-preferences.test.ts`. Esperado: FALHA porque o campo é descartado por `normalizeUiPreferences`.
- [ ] Passo 3: implemente o campo opcional e a regra em `normalizeUiPreferences` (incluir a chave só se válida, para o resultado sem o campo ficar idêntico ao atual). Em `importBackup`, depois de `normalizeUiPreferences(backup.uiPreferences)`, se o resultado não tem `notePanelWidth`, copiar o de `get().uiPreferences` (quando houver).
- [ ] Passo 4: rode os mesmos. Esperado: PASSA.
- [ ] Passo 5: commit `feat(core): preferência de largura do painel de notas`.

### Task 2: Contas puras do painel (`utils/notePanel.ts`)

**Arquivos:** Criar `src/utils/notePanel.ts`; Teste `src/__tests__/utils/notePanel.test.ts`.
**Interfaces:** Consome `NOTE_PANEL_MIN_WIDTH`/`NOTE_PANEL_MAX_WIDTH` (Task 1). Produz:
```ts
export const NOTE_PANEL_DEFAULT = 0.5
export const NOTE_PANEL_NARROW_PX = 900
export const NOTE_PANEL_STEP = 0.05
export const NOTE_AUTOSAVE_MS = 1500
export function resolveNotePanelFraction(value: number | undefined): number
export function notePanelLayout(areaWidth: number, fraction: number | undefined):
  { mode: 'split' | 'full'; panelWidth: number }
export function fractionFromPointer(areaLeft: number, areaWidth: number, pointerX: number): number
export function stepFraction(current: number, direction: -1 | 1): number
```
- [ ] Passo 1: testes — área 1200 sem fração → `{ split, 600 }`; fração 0,3 → 360; área 900 → split; área 899 → `{ full, 899 }` (ignora a fração); `fractionFromPointer(100, 1000, 400)` → 0,3 e `(100, 1000, 700)` → 0,5 (limitado), `(100, 1000, 50)` → 0,3; `stepFraction(0.5, 1)` → 0,5; `stepFraction(0.3, -1)` → 0,3; `stepFraction(0.4, 1)` → exatamente 0,45 (arredonda a 2 casas); `resolveNotePanelFraction(undefined)` → 0,5 e `(0.2)` → 0,5.
- [ ] Passo 2: rode `npm test -w sagyou -- src/__tests__/utils/notePanel.test.ts` (CI). Esperado: FALHA porque o módulo não existe.
- [ ] Passo 3: implemente as funções (puras, sem DOM).
- [ ] Passo 4: rode. Esperado: PASSA.
- [ ] Passo 5: commit `feat(notas): contas da largura do painel`.

### Task 3: Registro de gravações pendentes

**Arquivos:** Criar `src/services/pendingEdits.ts`; Modificar `src/store/kanban.ts` (`_flushPersist`, linha ~151); Teste `src/__tests__/services/pendingEdits.test.ts`.
**Interfaces:** Produz `registerPendingEdit(flush: () => void): () => void` (devolve o cancelamento) e `flushPendingEdits(): void`.
- [ ] Passo 1: testes — `flushPendingEdits` chama todas as funções registradas, uma vez cada; depois do cancelamento a função não é mais chamada; uma que lança não impede as outras (exceção engolida). Na store: um flush registrado que chama `updateNote(id, { content: 'novo' })` → `_flushPersist()` chama `storage.save` com a nota já com `'novo'` (o flush roda antes de ler o estado); sem nenhum registro, `_flushPersist` se comporta como hoje; flush de uma nota que já não existe não a recria.
- [ ] Passo 2: rode `npm test -w sagyou -- src/__tests__/services/pendingEdits.test.ts` (CI). Esperado: FALHA porque o módulo não existe.
- [ ] Passo 3: implemente o registro (conjunto de funções) e chame `flushPendingEdits()` na primeira linha de `_flushPersist`, antes de limpar o temporizador (o `updateNote` interno agenda `_persist`; o `clearTimeout` que vem depois já o cancela).
- [ ] Passo 4: rode. Esperado: PASSA, e `kanban.test.ts` segue verde.
- [ ] Passo 5: commit `feat(store): grava edições pendentes antes de salvar`.

### Task 4: Painel de edição (`NoteEditorPanel`)

**Arquivos:** Criar `src/components/NoteEditorPanel.tsx`; Teste `src/__tests__/components/NoteEditorPanel.test.tsx`.
**Interfaces:** Consome `NOTE_AUTOSAVE_MS` (Task 2), `registerPendingEdit` (Task 3), `NoteLinksDrawer` (Task 5, importado; nesta task usar um stub no teste). Produz:
```ts
export type NoteEdit = Partial<Pick<StickyNote, 'content' | 'color' | 'borderStyle' | 'taskIds' | 'connections' | 'goalIds' | 'completedAt'>>   // só o que mudou
interface NoteEditorPanelProps {
  note: StickyNote            // nunca type 'text'
  onChange: (edit: NoteEdit) => void   // chama updateNote no CanvasView; `note` vem sempre da store
  onClose: () => void
  linksOpen?: boolean         // para o teste; padrão: recolhida
}
```
O pai usa `key={note.id}`: trocar de nota desmonta o painel antigo, e o desmonte grava o que estava pendente.
- [ ] Passo 1: testes (RTL, `vi.useFakeTimers`):
  - região com nome "Editor da nota"; o campo de texto (placeholder "Escreva o conteúdo da nota...") recebe o foco ao abrir, com o cursor no fim;
  - digitar → "Salvando…"; antes de 1500 ms `onChange` não foi chamado; aos 1500 ms chamado uma vez com o texto novo e aparece "Salvo";
  - dois textos seguidos reiniciam a espera (uma só chamada);
  - desmontar com texto pendente chama `onChange` uma vez, e `flushPendingEdits()` também grava (e não duplica depois);
  - "Fechar" e Escape gravam o pendente e chamam `onClose`; com a gaveta de Conexões aberta, o primeiro Escape fecha só a gaveta;
  - marcar "Concluída": `onChange({ completedAt })` na hora, com o da nota se já existia, senão uma data ISO nova; desmarcar envia `{ completedAt: undefined }`;
  - clicar numa cor ou em "Pontilhada" chama `onChange` na hora só com `{ color }` ou `{ borderStyle }`;
  - texto digitado, depois a prop `note` chega com `connections` diferentes (conexão feita no canvas) e o temporizador dispara: `onChange` recebe só `{ content }`;
  - texto igual ao da nota na store não gera chamada;
  - evento `blur` da janela com texto pendente grava na hora;
  - `onChange` nunca recebe `x`, `y`, `width`, `height`, `fontSize` nem `images`;
  - não existem os botões "Salvar" e "Salvar e fechar".
- [ ] Passo 2: rode `npm test -w sagyou -- src/__tests__/components/NoteEditorPanel.test.tsx` (CI). Esperado: FALHA porque o componente não existe.
- [ ] Passo 3: implemente o painel portando do `NoteModal` o texto (com o estilo de nota concluída), "Concluída", a fileira de cores (`NOTE_COLORS`) e "Reta/Pontilhada"; rascunho local só do texto; gravação do texto com temporizador de `NOTE_AUTOSAVE_MS`, `registerPendingEdit`, ouvinte de `blur` da janela e limpeza no desmonte; cor, borda e Concluída chamam `onChange` direto, partindo da prop `note`; indicador `aria-live="polite"`; foco inicial e Escape. Sem ramos `isText`.
- [ ] Passo 4: rode. Esperado: PASSA.
- [ ] Passo 5: commit `feat(notas): painel de edição com salvamento automático`.

### Task 5: Gaveta de Conexões (`NoteLinksDrawer`)

**Arquivos:** Criar `src/components/NoteLinksDrawer.tsx`; Teste `src/__tests__/components/NoteLinksDrawer.test.tsx`; Modificar `src/components/NoteEditorPanel.tsx` (monta a gaveta).
**Interfaces:** Produz:
```ts
interface NoteLinksDrawerProps {
  noteId: string
  taskIds: string[]; connections: string[]; goalIds: string[]
  onChange: (next: { taskIds: string[] } | { connections: string[] } | { goalIds: string[] }) => void   // calculado a partir das props, que vêm da store
  open: boolean; onOpenChange: (open: boolean) => void
}
```
Porta do `NoteModal` as três listas (Tasks, Notas, Metas), os menus "Vincular task...", "Vincular nota..." e "Vincular meta..." com filtro e o limite de 25 itens. A lista de tasks ignora tasks concluídas e de projetos arquivados (regra de hoje).
- [ ] Passo 1: testes — recolhida: só a faixa com o botão "Conexões" e o total (tasks + notas + metas); abrir mostra a gaveta com largura máxima 288 px e as três listas; vincular uma task chama `onChange` com o id acrescentado; remover um vínculo o retira; "Vincular nota..." não oferece a própria nota, blocos de texto, notas concluídas nem as já vinculadas; sem resultados mostra "Nenhum resultado".
- [ ] Passo 2: rode `npm test -w sagyou -- src/__tests__/components/NoteLinksDrawer.test.tsx` (CI). Esperado: FALHA porque o componente não existe.
- [ ] Passo 3: implemente copiando a lógica e as classes dos menus do `NoteModal` para o componente; a gaveta é um painel posicionado sobre o texto (não ao lado), com `aria-label="Conexões"`.
- [ ] Passo 4: rode. Esperado: PASSA.
- [ ] Passo 5: commit `feat(notas): conexões numa gaveta recolhida`.

### Task 6: Divisor da largura (`NotePanelDivider`)

**Arquivos:** Criar `src/components/NotePanelDivider.tsx`; Teste `src/__tests__/components/NotePanelDivider.test.tsx`.
**Interfaces:** Consome `fractionFromPointer`, `stepFraction` (Task 2). Produz:
```ts
interface NotePanelDividerProps {
  fraction: number
  getArea: () => { left: number; width: number }   // retângulo da área do Canvas
  onPreview: (fraction: number) => void             // durante o arrasto (sem gravar)
  onCommit: (fraction: number) => void              // ao soltar ou a cada tecla
}
```
- [ ] Passo 1: testes — `role="separator"`, `aria-orientation="vertical"`, `aria-label="Redimensionar o painel da nota"`, `aria-valuenow` em % inteiro, `aria-valuemin=30`, `aria-valuemax=50`, focável; arrastar (mousedown, mousemove no `window`, mouseup) chama `onPreview` durante o movimento e `onCommit` uma única vez ao soltar, sempre limitado a 0,3–0,5; seta direita/esquerda chamam `onCommit` com ±0,05; nos limites não chama com valor fora da faixa.
- [ ] Passo 2: rode `npm test -w sagyou -- src/__tests__/components/NotePanelDivider.test.tsx` (CI). Esperado: FALHA porque o componente não existe.
- [ ] Passo 3: implemente com eventos de mouse no `window` durante o arrasto (como o pan do `CanvasView`); cursor `col-resize`; remove os ouvintes ao soltar e ao desmontar.
- [ ] Passo 4: rode. Esperado: PASSA.
- [ ] Passo 5: commit `feat(notas): divisor do painel`.

### Task 7: Integração no `CanvasView` e remoção do `NoteModal`

**Arquivos:** Modificar `src/components/views/CanvasView.tsx` (estado `noteModalId` ~linha 60, guardas nas linhas ~100, ~203 e ~223, raiz ~260, bloco do modal ~507); Modificar `src/components/StickyNoteCard.tsx` (`tabIndex={-1}` na raiz do card de nota comum, ~linha 268, para receber o foco; o destaque já existe na prop `highlighted`); **Remover** `src/components/modals/NoteModal.tsx`; Criar `src/__tests__/components/CanvasView.test.tsx`.
**Interfaces:** Consome tudo das Tasks 1–6 e `useKanbanStore` (`updateNote`, `uiPreferences`, `setUiPreferences`). Produz o comportamento da spec; nenhuma API nova para o `App.tsx` (`CanvasView` mantém as mesmas props).
Estrutura: raiz `absolute inset-0 flex` (com `ref` de medição); **tudo o que hoje está dentro do elemento do `containerRef` (camada transformada, toolbar flutuante de zoom/modo, estado vazio) vai para a área do canvas**, e o `ConfirmDialog` de exclusão fica na raiz; a área do canvas fica sempre montada (o efeito da roda, com `[]`, depende do `containerRef` no primeiro render):  → `[NoteEditorPanel (largura = notePanelLayout)] [NotePanelDivider] [área do canvas = containerRef, relative flex-1 min-w-0 overflow-hidden]`; em `mode: 'full'` o painel ocupa a raiz, a área do canvas ganha `hidden` (continua montada) e não há divisor. A largura da raiz vem de `ResizeObserver` (`entry.contentRect.width`); sem `ResizeObserver` usa `clientWidth` do elemento na montagem. Nos testes, o `ResizeObserver` é um stub definido no próprio arquivo, que guarda o callback para o teste disparar com `contentRect.width` 1200 ou 899 (o jsdom não mede). Abrir/trocar: `setNoteModalId(id)` (renomear para `openNoteId`); `highlighted` do card = nota aberta ou `searchTargetId`. Fechar devolve o foco ao card (`[data-note-id]`). Remover os guardas `noteModalIdRef` de roda, arrastar e duplo clique. Largura: `setUiPreferences({ ...uiPreferences, notePanelWidth })` só no `onCommit`; durante o arrasto, estado local.
- [ ] Passo 1: testes (RTL; store com um projeto e três notas comuns + um bloco de texto; `ResizeObserver` simulado):
  - clicar no corpo de uma nota comum abre o painel "Editor da nota" com o texto dela; clicar num bloco de texto não abre nada;
  - com o painel aberto, clicar em outra nota troca o conteúdo e grava a primeira (a store tem o texto digitado antes da troca, sem esperar 1500 ms);
  - a nota aberta recebe o destaque (anel); ao fechar, o foco vai para o card dela;
  - área de 1200 px: painel de 600 px; com `notePanelWidth: 0.3`, 360 px; arrastar o divisor e soltar grava `uiPreferences.notePanelWidth` uma vez;
  - área de 899 px: painel ocupa tudo, sem divisor, e a área do canvas está escondida porém no documento; alargar para 1200 volta a dividir;
  - zoom e posição: fazer zoom com a roda e arrastar o fundo, abrir e fechar o painel → os valores de `transform` da camada do canvas são os mesmos; a roda e o duplo clique funcionam com o painel aberto;
  - duplo clique no canvas com o painel aberto cria a nota no ponto relativo ao retângulo da área do canvas (container deslocado);
  - apagar a nota aberta (ou removê-la da store) fecha o painel e não recria a nota; texto pendente no momento não a ressuscita;
  - bloquear e fechar o app passam por `_flushPersist` (o que `useAppLock` e `CloseLifecycle` chamam): com texto pendente, a store o recebe;
  - desmontar o `CanvasView` e trocar a prop `project` com texto pendente gravam o texto (sair do Canvas e trocar de projeto);
  - uma busca que remonta o `CanvasView` (nova `key`) com o painel aberto e texto pendente grava o texto e o painel não reaparece;
  - `onChange` do painel chama `updateNote` só com os campos da Task 4 (posição e tamanho da nota intactos, mesmo se ela foi arrastada com o painel aberto).
- [ ] Passo 2: rode `npm test -w sagyou -- src/__tests__/components/CanvasView.test.tsx` (CI). Esperado: FALHA porque o `CanvasView` ainda abre o `NoteModal`.
- [ ] Passo 3: implemente a estrutura acima, remova o `NoteModal.tsx` e confirme que nada mais o importa (busca por `NoteModal`); atualize o texto do guia "Como funciona" se algum artigo de Canvas descrever o editor em tela cheia (`guide/content.ts`; o teste do guia confere cada destino).
- [ ] Passo 4: rode `CanvasView.test.tsx`, `StickyNoteCard.test.tsx` e `SearchTargets.test.tsx`. Esperado: PASSA.
- [ ] Passo 5: commit `feat(notas): editor da nota em painel lateral no Canvas`.

### Task 8: Fechamento

**Arquivos:** Modificar `CLAUDE.md`, `GUIDE.md`, `README.md` (só se citarem o editor de notas em tela cheia, `NoteModal` ou `UiPreferences`; hoje o `CLAUDE.md` descreve `UiPreferences` e deve ganhar `notePanelWidth`); `apps/desktop/package.json` e `package-lock.json` (versão do desktop **1.15.0 → 1.16.0**, feature compatível).
- [ ] Passo 1: CI completo (typecheck, lint pelo filtro de diff, suíte e cobertura) com a branch empurrada quando Luis pedir; corrigir o que falhar.
- [ ] Passo 2: verificação no app (`npm run dev`, com cópia dos dados): abrir uma nota → painel à esquerda com o texto focado; trocar de nota; digitar e ver o card mudar no canvas e "Salvo"; arrastar o divisor, fechar o app e reabrir (largura lembrada); Conexões recolhidas e aberta; encolher a janela abaixo de 900 px; Escape; bloquear pelo atalho com texto recém-digitado e conferir depois de desbloquear.
- [ ] Passo 3: `/sagyou-review` (com `sagyou-ui-reviewer`), depois `/sagyou-pr` (estágio 5).
- [ ] Passo 4: commit `docs(notas): painel lateral no CLAUDE.md` e `chore(release): desktop 1.16.0` conforme o `sagyou-pr`.
