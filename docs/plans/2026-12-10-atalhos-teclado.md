# Plano de implementação: atalhos de teclado

Status: approved by Luis on 2026-12-10
Spec: docs/specs/2026-12-10-atalhos-teclado.md
Branch: feature/atalhos-teclado

**Objetivo:** trocar de tela e de sessão pelo teclado e mostrar cada atalho onde ele funciona.
**Arquitetura:** uma lista única em `utils/shortcuts.ts` com funções puras que reconhecem as teclas;
um hook no `App` para telas, o listener do `FleetView` para sessões, e um componente de dica.

**Depende de** `feature/divisoes-terminais` já estar na `develop` (a ordem das abas vem de
`groupTabs`). Antes de construir, atualizar esta branch com a `develop`.

Caminhos relativos a `apps/desktop/src/renderer/src/`. Os testes rodam no CI do PR, não localmente.

## Restrições Globais

- `Ctrl+1` Início, `2` Board, `3` Financeiro, `4` Sessões de código, `5` Próximas, `6` Metas,
  `7` Hábitos, `8` Planejamento, `9` Canvas; `Ctrl+,` Configurações. `⌘` no macOS.
- Número fixo; área desligada (`isViewEnabled`) não responde.
- `Alt+1…9` aba N; `Ctrl+Tab` / `Ctrl+Shift+Tab` próxima / anterior, dando a volta.
- `AltGr` não dispara. Nada de remapear nem atalho global do sistema.
- Dica em selo neutro, sem cor com opacidade; `aria-keyshortcuts` no controle.
- Nenhuma tecla existente muda de comportamento. Sem dados persistidos.

## Foco de Review

1. Campo que salva ao perder o foco e o usuário troca de tela pelo teclado: o valor é salvo. Task 2.
2. App bloqueado ou diálogo aberto: nada navega. Task 2.
3. Foco no terminal: o atalho age e nada é enviado ao programa. Tasks 2 e 3.
4. `AltGr+número` (`@`, `{` em alguns teclados) continua digitando. Tasks 1 e 3.
5. Dica que promete tecla inexistente (`Esc` em `TransactionRow` salva, não cancela). Task 5.

### Task 1: lista única e reconhecimento das teclas

**Arquivos:** Criar `utils/shortcuts.ts` (recebe o conteúdo de `components/ai/fleet/shortcuts.ts`,
que é removido); ajustar os imports em `components/ai/fleet/ShortcutBar.tsx` e `guide/content.ts`.
Testes `__tests__/utils/shortcuts.test.ts` e
`__tests__/components/ShortcutHints.test.tsx` (já existe: importa o arquivo removido e fixa a lista
de 7 `keys`; atualizar os dois).
**Interfaces:** Produz:

```ts
SHORTCUTS: Shortcut[]            // os atuais, mais telas, sessões e campos
VIEW_SHORTCUTS: { code: string; view: AppView; keys: string }[]
viewShortcut(event: KeyboardEvent): AppView | null
sessionShortcut(event: KeyboardEvent): { index: number } | { step: 1 | -1 } | null
shortcutLabel(keys: string): string  // no macOS troca Ctrl por ⌘
ariaShortcut(keys: string): string   // `Control+2`, ou `Meta+2` no macOS
```

- [ ] Teste: `Digit1…9` e `Comma` com `ctrlKey` ou `metaKey`, sem Shift/Alt → a tela da tabela;
      `Numpad1…9` também (decisão do construtor).
- [ ] Teste: `Alt+Digit1` → `{ index: 0 }`; com `ctrlKey` ou `getModifierState('AltGraph')` → `null`;
      `Ctrl+Tab` → `{ step: 1 }`, com Shift → `{ step: -1 }`.
- [ ] Implementar por `event.code`.
- [ ] Commit `feat(atalhos): lista única de atalhos`

### Task 2: trocar de tela

**Arquivos:** Criar `hooks/useViewShortcuts.ts`; modificar `App.tsx`,
`components/ai/liveTerminals.ts` (`handleKeys`). Testes `__tests__/hooks/useViewShortcuts.test.tsx`
e `__tests__/components/ShortcutHints.test.tsx`.
**Interfaces:** `useViewShortcuts({ unlocked: boolean, features: FeatureId[],
onView: (view: AppView) => void }): void`. `onView` é o mesmo caminho do clique na barra lateral.

- [ ] Teste: `Ctrl+3` chama `onView('financial')`; sem a feature `financial`, não chama.
- [ ] Teste: `unlocked: false` ou existindo `[aria-modal="true"]` no documento, não chama.
- [ ] Teste: com o foco num campo que salva no `blur`, o `blur` acontece antes de `onView`.
- [ ] Teste: `handleKeys` devolve `false` para os atalhos de tela e de sessão.
- [ ] Implementar com `preventDefault` e `document.activeElement.blur()` antes de navegar.
- [ ] Commit `feat(atalhos): trocar de tela pelo teclado`

### Task 3: trocar de sessão

**Arquivos:** Modificar `components/ai/FleetView.tsx`, `AgentTerminal.tsx`,
`fleet/Workspaces.tsx`, `fleet/ShellTerminal.tsx`, `fleet/ServerTerminal.tsx`.
Teste `__tests__/components/FleetView.test.tsx` e `FleetTiled.test.tsx`.
**Interfaces:** Consome `sessionShortcut` e `groupTabs`. Ordem = `groupTabs(items, splits).flat()`.

- [ ] Teste: `Alt+2` seleciona a segunda aba exibida; `Alt+9` sem nona aba não faz nada.
- [ ] Teste: `Ctrl+Tab` na última volta à primeira; em "Nova sessão" vai à primeira.
- [ ] Teste: aba de uma divisão → divisão na tela com aquele painel ativo; funciona com as abas
      escondidas.
- [ ] Teste: `AltGr+2` não troca de aba.
- [ ] Teste: o terminal da sessão única recebe `focused` (também servidor e terminal comum).
- [ ] Implementar no listener da tela, ignorado com `[aria-modal="true"]` aberto.
- [ ] Commit `feat(atalhos): trocar de sessão pelo teclado`

### Task 4: dicas na navegação, abas, busca e diálogos

**Arquivos:** Criar `components/ShortcutHint.tsx`; modificar `components/layout/Sidebar.tsx`,
`components/ai/fleet/SessionTabs.tsx`, `ShortcutBar.tsx`, `components/modals/SearchModal.tsx`,
`components/ModalBase.tsx`, `components/NoteEditorPanel.tsx`, `NotePanelDivider.tsx`,
`components/layout/SectionedPage.tsx`, `components/views/GuideView.tsx`.
Teste `__tests__/components/ShortcutHints.test.tsx`.
**Interfaces:** Produz `<Kbd keys="Ctrl+2" />` e
`<FieldHint text="Enter salva · Esc cancela">{campo}</FieldHint>` (visível em `focus-within`,
posição absoluta, ligada ao campo por `aria-describedby`).

- [ ] Teste: item da barra tem `aria-keyshortcuts="Control+2"` e o selo aparece em hover/foco; o
      nome acessível do item continua sendo só o rótulo; recolhida, `title="Board (Ctrl+2)"`.
- [ ] Teste: abas 1 a 9 mostram `Alt+N`; a décima não. A barra de atalhos mostra `Alt+1…9` com
      duas sessões ou mais.
- [ ] Teste: busca mostra `↑↓ escolher · Enter abrir · Esc fechar`, **no lugar** do rodapé atual
      (`↑ ↓ selecionar · …`). O selo `Ctrl K` da barra lateral fica como está.
- [ ] Teste: o botão Configurações, que não passa por `renderNavItem`, também mostra `Ctrl+,`.
- [ ] `ShortcutBar` ganha `canSwitch: boolean` (duas abas ou mais, contando servidores).
- [ ] Selos e `aria-keyshortcuts` usam `shortcutLabel` e `ariaShortcut`.
- [ ] Textos: `Esc` (painel de nota), `← → muda a largura`, `↑ ↓ troca de seção`, `Esc limpa`.
      Em `ModalBase` a dica é uma legenda `Esc fecha` junto do diálogo (decisão do construtor: um
      lugar só em vez de cada botão de fechar), trocável por `escHint?: string`. Onde Esc faz mais
      que fechar: `RestoreSyncDialog` → `Esc pausa`; `ExternalApprovalDialog` → `Esc recusa`;
      `DuplicateFileDialog` → `Esc não copia`.
- [ ] Commit `feat(atalhos): dicas na navegação e nos diálogos`

### Task 5: dicas nos campos

**Arquivos:** Modificar, em `components/`: `SprintBadge.tsx`, `GoalCard.tsx`, `StickyNoteCard.tsx`,
`TaskCard.tsx` (a dica vai na alça de arrastar, que recebe o foco), `modals/TaskModal.tsx`, `modals/ProjectModal.tsx`,
`views/FilesView.tsx`, `views/PlanView.tsx`, `settings/SyncSettings.tsx` e, em `financial/`,
`TableSidebar`, `YieldsTab`, `FinanceTab`, `FinancialGoalCard`, `TransactionDetails`, `MonthJump`,
`ShoppingTab`, `TransactionRow`, `TransactionRecordPanel`. Teste `ShortcutHints.test.tsx`.

- [ ] Para cada campo, ler o `onKeyDown` e escrever só o que ele faz: `Enter salva · Esc cancela`
      onde Esc descarta; `Enter salva` / `Enter adiciona` onde só Enter age (inclusive
      `TransactionRow`); `Esc cancela` onde só Esc age. Outros verbos (decisão do construtor):
      `MonthJump` → `Enter vai ao mês`; `SyncSettings` → `Enter mostra o código`.
- [ ] Teste: renomear sprint → `Enter salva · Esc cancela`; tags → `Enter ou vírgula adiciona ·
      Backspace remove a última`; descrição da meta financeira → `Ctrl+Enter salva`; valor em
      `TransactionRow` → `Enter salva`, sem "cancela"; card do Board com foco →
      `Espaço pega e solta · setas movem · Esc cancela`.
- [ ] Commit `feat(atalhos): dicas nos campos`

### Task 6: guia, docs e entrega

**Arquivos:** Modificar `guide/content.ts`, `CLAUDE.md`, `GUIDE.md`, `README.md`.

- [ ] Ampliar o artigo que já existe (`sessoes-atalhos`, no mesmo capítulo) para o app inteiro,
      gerado de `SHORTCUTS`, ajustando o parágrafo sobre a linha dos terminais (decisão do
      construtor). Teste do guia continua verde.
- [ ] CI do PR verde.
- [ ] Conferir no app: Linux e Windows, com foco no terminal, teclado com AltGr, tema e barra
      recolhida.
- [ ] `sagyou-review` (com `sagyou-ui-reviewer`) e PR para `develop`.
- [ ] Commit `docs(atalhos): guia e documentação`
