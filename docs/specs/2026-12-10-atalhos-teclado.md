# Atalhos de teclado: trocar de tela, trocar de sessão e dicas nos próprios campos

Status: approved by Luis on 2026-12-10
Branch: feature/atalhos-teclado

## Por quê

O app já tem várias teclas, mas só dá para saber que existem testando ou lendo o "Como funciona".
Para trocar de tela ou de sessão de código é preciso o mouse.

## Objetivos

1. Ver cada atalho no lugar onde ele funciona.
2. Ir para as principais telas pelo teclado.
3. Trocar de sessão de código pelo teclado, com ou sem a tela dividida.

## Fora do escopo

- Remapear atalhos.
- Atalhos globais do sistema (com o Sagyou em segundo plano).
- Atalhos para criar ou editar itens (nova tarefa, novo lançamento).
- Mudar o que as teclas de hoje fazem.
- O app de celular.

## Decisões (de Luis)

- A dica pode aparecer ao passar o mouse, num canto, ou como o Ctrl+K da busca.
- Ctrl com alguma tecla troca de área (Início, tarefas, Financeiro etc.).
- Alt+número (ou parecido) troca de terminal.

## Decisões do construtor (o agente decidiu; o humano pode mudar)

### Telas

| Tecla | Tela |
| --- | --- |
| `Ctrl+1` | Início |
| `Ctrl+2` | Board |
| `Ctrl+3` | Financeiro |
| `Ctrl+4` | Sessões de código |
| `Ctrl+5` | Próximas |
| `Ctrl+6` | Metas |
| `Ctrl+7` | Hábitos |
| `Ctrl+8` | Planejamento |
| `Ctrl+9` | Canvas |
| `Ctrl+,` | Configurações |

- O número é fixo: esconder uma área na barra lateral não renumera as outras.
- Concluídas, Relatórios, Arquivos, Grafo, Memória e Como funciona ficam sem número.
- Número em vez de letra porque os programas no terminal usam quase todo `Ctrl+letra`.
- No macOS é `⌘` no lugar de `Ctrl`.

### Sessões

- `Alt+1` a `Alt+9`: a aba nessa posição. `Ctrl+Tab` e `Ctrl+Shift+Tab`: a próxima e a anterior.
- O app fica com essas teclas mesmo com o foco no terminal. Quem usa `Alt+número` dentro do shell
  perde isso no Sagyou.

### Dicas

- Botões, itens da barra lateral e abas: a tecla aparece ao passar o mouse ou focar.
- Campos de texto: uma linha pequena perto do campo, só enquanto ele está com o foco.
- Um componente único e uma lista única de atalhos, a mesma do "Como funciona".

## Comportamento

### Trocar de tela

- Faz o mesmo que clicar no item da barra lateral.
- Área desligada em Configurações → Barra lateral: a tecla não faz nada.
- Não faz nada com o app bloqueado, durante o fechamento ou com um diálogo aberto (a busca é um
  diálogo).
- Vale também com o foco num campo de texto ou num terminal. Texto digitado não se perde (o painel
  de nota salva antes, como ao trocar de tela pelo mouse).

### Trocar de sessão

- Só na tela Sessões de código.
- A posição é a ordem das abas, incluindo terminais comuns e servidores Remote Control.
- Número sem aba: nada acontece. `Ctrl+Tab` dá a volta no fim.
- Aba que faz parte de uma divisão: a divisão aparece com aquele painel ativo.
- O cursor vai para o terminal escolhido.
- Funciona com as abas escondidas (`Ctrl+Shift+F`).
- `AltGr` não dispara os atalhos.

### Onde cada dica aparece

| Lugar | Texto |
| --- | --- |
| Busca na barra lateral | `Ctrl+K` |
| Itens da barra lateral com número | `Ctrl+1`, `Ctrl+2`… |
| Abas das sessões (1ª a 9ª) | `Alt+1`, `Alt+2`… |
| Resultados da busca | `↑↓ escolher · Enter abrir · Esc fechar` |
| Fechar de diálogos e do painel de nota | `Esc` |
| Divisor do painel de nota | `← → muda a largura` |
| Menu de Configurações e do Como funciona | `↑ ↓ troca de seção` |
| Busca do Como funciona | `Esc limpa` |
| Edição rápida (sprints, tabelas, fontes, arquivos) | `Enter salva · Esc cancela` |
| Campos que só confirmam com Enter | `Enter salva` ou `Enter adiciona` |
| Tags da tarefa | `Enter ou vírgula adiciona · Backspace remove a última` |
| Descrição da meta financeira | `Ctrl+Enter salva` |
| Card do Board com o foco | `Espaço pega e solta · setas movem · Esc cancela` |

- A dica nunca diz uma tecla que não funciona naquele campo. Cada texto é conferido contra o código
  na implementação.
- A barra de atalhos embaixo dos terminais ganha `Alt+1…9` quando há duas sessões ou mais.
- "Como funciona" ganha um artigo com todos os atalhos do app, gerado da mesma lista.

## Dados

Sem mudança de dados.

## Telas

- Tecla num selo neutro (borda e texto cinza, sem cor com opacidade), conforme `UI_DESIGN.md`.
- A dica não empurra o conteúdo nem cobre o que está sendo digitado.
- Com a barra lateral recolhida, a tecla aparece junto do nome ao passar o mouse.
- Leitores de tela recebem o atalho por `aria-keyshortcuts`.

## Perguntas em aberto

Nenhuma.
