# Plano de implementação: várias divisões de terminais

Status: approved by Luis on 2026-12-10
Spec: docs/specs/2026-12-10-divisoes-terminais.md
Branch: feature/divisoes-terminais

**Objetivo:** guardar várias divisões ao mesmo tempo nas Sessões de código.
**Arquitetura:** o estado `SplitNode | null` do `FleetView` vira `SplitNode[]`; as regras são funções
puras em `tiling.ts`. A divisão na tela é a que contém a sessão selecionada. Nada muda no main.

Caminhos relativos a `apps/desktop/src/renderer/src/`. Os testes rodam no CI do PR, não localmente.

## Restrições Globais

- Limite de 6 painéis (`MAX_PANES`) por divisão; texto "No máximo 6 painéis.".
- Cada sessão está em no máximo uma divisão. Servidor Remote Control nunca entra.
- Divisão com menos de 2 painéis deixa de existir.
- As divisões vivem só na memória (`fleetSelection.ts`); nada persistido.
- Trocar de aba, divisão ou tela não recria terminal (painéis com `key` da sessão).
- Contorno do grupo cinza sólido, sem cor com opacidade.

## Foco de Review

1. Arrastar com outra divisão existente: as outras ficam idênticas. Testado nas Tasks 1 e 2.
2. Mover painel de A para B quando A tem 2: A some e a sessão restante fica sozinha. Task 1.
3. Antes de o main responder (`hydrated`/`terminalsLoaded` falsos): nenhuma divisão é podada. Task 2.
4. `Ctrl+Shift+Enter` e troca de aba antes de o terminal abrir: ele entra na divisão de onde foi
   pedido, sem desfazer outra. Task 2.
5. Cartão de aprovação em divisão fora da tela: a aba continua marcada. Task 3.

Dados persistidos existentes: nenhum afetado.

### Task 1: regras puras de várias divisões

**Arquivos:** Modificar `components/ai/fleet/tiling.ts`. Teste `__tests__/utils/tiling.test.ts`.
**Interfaces:** Produz:

```ts
splitOf(splits: SplitNode[], key: string): SplitNode | null
detach(splits: SplitNode[], key: string): SplitNode[]
pruneAll(splits: SplitNode[], keys: string[]): SplitNode[]
dropInto(splits: SplitNode[], target: string, moved: string, edge: Edge):
  { splits: SplitNode[]; full: boolean }
groupTabs<T extends { key: string }>(items: T[], splits: SplitNode[]): T[][]
```

- [ ] Teste: com A=`[a|b]`, `dropInto` de `d` em `c` devolve A intacta (mesma referência) e B=`[c|d]`.
- [ ] Teste: mover `b` de A para B deixa só B com `c,d,b`; `detach` do penúltimo remove a divisão.
- [ ] Teste: `dropInto` de um 7º painel devolve `full: true` e os mesmos `splits`; a divisão de
      origem não perde o painel.
- [ ] Teste: `target === moved` não muda nada. Reordenar dentro da mesma divisão cheia funciona.
- [ ] Teste: `pruneAll` tira sessões mortas e divisões com menos de 2.
- [ ] Teste: `groupTabs([a,b,c,d], [[d|b]])` → `[[a],[b,d],[c]]` (grupo na posição da primeira aba
      dele, ordem interna igual à das abas).
- [ ] Implementar sobre `splitPane`, `removePane` e `prune`, que continuam como estão.
- [ ] Commit `feat(fleet): regras para várias divisões`

### Task 2: FleetView com várias divisões

**Arquivos:** Modificar `components/ai/FleetView.tsx`, `components/ai/fleet/fleetSelection.ts`,
`components/ai/fleet/TiledWorkspace.tsx`. Teste `__tests__/components/FleetTiled.test.tsx`.
**Interfaces:** Consome a Task 1. Produz `retainedSplits(): SplitNode[]` e
`retainSplits(splits: SplitNode[]): void` (substituem `retainedSplit`/`retainSplit`).

- [ ] Teste: montar A, montar B, voltar à aba de A: os mesmos dois painéis. Aba solta: nenhum painel.
- [ ] Teste: encerrar uma sessão de A não muda B.
- [ ] Teste: soltar o título de um painel nas abas o tira só da divisão dele; a seleção vai para o
      primeiro que sobrou.
- [ ] Teste: arrastar e soltar nas abas uma aba de divisão que **não** está na tela não muda nada,
      como hoje (decisão do construtor).
- [ ] Teste: encerrar o painel ativo de B deixa a tela em B, no painel que sobrou (ou na sessão que
      ficou sozinha), sem pular para A (decisão do construtor).
- [ ] Teste: sair da tela e voltar (`retainThread`) mantém A e B.
- [ ] Teste: antes de o main responder, as divisões guardadas continuam.
- [ ] Teste: `Ctrl+Shift+Enter` em A com a promessa pendente, selecionar B, resolver: o terminal
      entra em A, B não muda e a seleção vai para o terminal novo.
- [ ] Teste: ampliar em A (`Ctrl+Shift+M`), trocar para B e voltar: A não está ampliada.
- [ ] Implementar: `split = splitOf(splits, effective)`; `addPane` usa atualização funcional
      `setSplits(current => …)` (se o alvo sumiu, o terminal abre sozinho); em `TiledWorkspace` o
      zoom volta a falso quando a divisão nova não tem nenhum painel em comum com a anterior, sem
      remontar o componente (abrir ou encerrar um painel na mesma divisão mantém a ampliação).
- [ ] Commit `feat(fleet): manter várias divisões`

### Task 3: abas agrupadas

**Arquivos:** Modificar `components/ai/fleet/SessionTabs.tsx`, `components/ai/FleetView.tsx`.
Testes `__tests__/components/FleetTiled.test.tsx` e
`SessionTabs.test.tsx`.
**Interfaces:** `SessionTabs` ganha `splits?: SplitNode[]` (padrão `[]`) e renderiza `groupTabs(items, splits)`.

- [ ] Teste: as abas de uma divisão ficam dentro de `role="group"` com nome
      `Divisão: <título>, <título>`; abas sozinhas não ganham grupo.
- [ ] Teste: aba com aprovação pendente dentro de grupo fora da tela mantém o rótulo de status.
- [ ] Implementar com contorno `border-[#55555f]`. O contador "Ativas · N" não muda.
- [ ] Commit `feat(fleet): agrupar as abas de cada divisão`

### Task 4: guia, docs e entrega

**Arquivos:** Modificar `guide/content.ts` (Sessões de código), `CLAUDE.md`, `GUIDE.md`, `README.md`
(onde descreverem a divisão única).

- [ ] Texto do guia: dá para ter várias divisões; cada aba escolhe a sua; valem até fechar o Sagyou.
- [ ] CI do PR verde (typecheck, testes, lint do diff).
- [ ] Conferir no app (`npm run dev`) o exemplo da spec: A com 2 projetos, B com Claude + terminal,
      C com 3 terminais.
- [ ] `sagyou-review` e PR para `develop`.
- [ ] Commit `docs(fleet): várias divisões`
