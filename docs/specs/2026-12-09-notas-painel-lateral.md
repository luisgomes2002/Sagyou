# Notas: editor em painel lateral

Status: approved by Luis on 2026-12-09
Branch: feature/notas-painel-lateral
Task: "Notas: editor ao lado da lista (metade da tela), sem cobrir tudo" (sprint "Notas e Sessões de código — layout")

## Por quê

No Canvas, clicar numa nota comum abre o `NoteModal`: uma camada que cobre a janela inteira (`fixed inset-x-0 bottom-0 top-9`). Enquanto se escreve, o canvas some, e não dá para olhar uma nota enquanto se escreve outra. Luis quer ver o canvas e a nota ao mesmo tempo.

## Objetivos

- Clicar numa nota comum abre o editor num painel à direita, ocupando no máximo metade da área do Canvas; o canvas continua visível e utilizável na outra metade.
- Trocar de nota com o painel aberto troca o conteúdo sem fechar o painel e sem perder nada.
- O texto é salvo sozinho, e o card no canvas muda ao vivo.

## Fora do escopo

- Blocos de texto do canvas (`type: 'text'`): continuam sendo editados direto no canvas, como hoje (veja "Decisões").
- Dois painéis ao mesmo tempo, painel à esquerda ou flutuante.
- Mudar o formato persistido das notas, o canvas em si (zoom, arrastar, conexões) ou o app mobile.
- Abrir o painel a partir da busca global (Ctrl+K): ela continua só rolando até o card e destacando.
- Formatação rica ou Markdown no texto da nota.
- A tela de Sessões de código (outra task da mesma sprint).

## Decisões (de Luis)

1. Com o painel aberto, clicar em outra nota **troca** o painel para ela, salvando a anterior antes.
2. A barra **Conexões** (tasks, notas e metas vinculadas) fica **recolhida por padrão**, numa faixa estreita com um botão para abrir. Aberta, aparece como gaveta sobre o texto, não ao lado dele.
3. O canvas passa a ocupar só a outra metade e **não se mexe sozinho**: zoom e posição ficam como estão, sem centralizar a nota clicada. A nota clicada pode ficar fora da parte visível.
4. A largura abre em **metade** e pode ser arrastada pela borda, entre **30% e 50%**. A largura escolhida fica lembrada neste PC.
5. A nota **salva sozinha** uns instantes depois de parar de digitar; o card no canvas se atualiza ao vivo. O X deixa de descartar o que foi digitado.
6. Em janela **estreita (menos de 900 px)** o painel ocupa a área inteira do Canvas, como hoje, e o canvas fica escondido enquanto a nota está aberta.

## Decisões do construtor (o agente decidiu; o humano pode mudar)

- **Correção sobre os blocos de texto.** Na entrevista eu disse que blocos de texto abrem o `NoteModal`; não abrem. `CanvasView` passa `onOpenModal` só para notas comuns, e o bloco de texto tem edição própria no card (Fonte e Largura numa barrinha ao passar o mouse). Por isso a resposta "os dois tipos no mesmo painel" não se aplica: **nada muda para blocos de texto**. Os ramos `isText` do `NoteModal` (fonte e largura) são código morto e saem junto com a reescrita.
- **Largura da área.** "Metade" é metade da área do Canvas (a janela sem a barra lateral do app), não da janela inteira. O limite de 900 px é a largura dessa área.
- **Onde guardar a largura.** Campo opcional novo `notePanelWidth` (fração entre 0,3 e 0,5; ausente = 0,5) em `UiPreferences` (`packages/core/src/types.ts`), que já vive em `settings`, não sincroniza e entra no backup. `normalizeUiPreferences` precisa lê-lo, senão ele é descartado ao carregar. Valor fora da faixa ou inválido vira o padrão. Gravar só ao soltar o divisor, não a cada movimento.
- **Salvamento.** Espera de 1,5 s depois da última tecla, chamando a action `updateNote` existente. Também salva na hora ao trocar de nota, fechar o painel, sair do Canvas ou trocar de projeto, bloquear o Sagyou, fechar o app (o fluxo de fechamento já faz o flush do renderer) e quando a janela perde o foco. Nenhuma tecla pode se perder nesses caminhos.
- **Indicador.** Texto discreto na barra do painel: "Salvando…" e depois "Salvo" (`aria-live="polite"`). Sem cor chamativa.
- **Nota em edição.** O card da nota aberta fica com o destaque que o canvas já usa (anel roxo) para mostrar qual nota está no painel.
- **Fechar.** Botão "Fechar" e Escape. Se a gaveta de Conexões ou um menu de vínculo estiver aberto, o Escape fecha primeiro isso.
- **Nota removida com o painel aberto** (apagada no canvas, ou por outro aparelho via sync): o painel fecha. Se o texto da nota mudar por fora (outro aparelho ou um agente pelo MCP) enquanto há texto sendo digitado, a última gravação ganha, sem conflito registrado, com uma exceção: um rascunho que voltou ao texto original não desfaz a mudança de fora. Não há mesclagem dentro do painel.
- **Botões.** Saem "Salvar" e "Salvar e fechar". O campo "Concluída" continua, na barra de baixo.

## Comportamento

- **Abrir.** Clique no corpo de uma nota comum, como hoje. O painel entra deslizando da direita para a esquerda, com a largura salva (padrão 50%), e sai pelo mesmo caminho (sem animação com "reduzir movimento"); o card clicado não ganha borda de destaque; o campo de texto recebe o foco, com o cursor no fim do texto. O canvas é redimensionado para o restante, mantendo zoom e posição.
- **Trocar de nota.** Clicar em outra nota comum com o painel aberto grava a atual, troca o conteúdo e mantém o foco no texto. Clicar num bloco de texto ou no fundo do canvas não fecha o painel.
- **Texto.** Área de texto de altura total, com os mesmos placeholder e estilo de hoje. Nota concluída continua mostrada riscada e apagada.
- **Conexões.** A faixa estreita fica na borda direita do painel, com o botão "Conexões" e o total de vínculos (tasks + notas + metas). Ao abrir, a gaveta (largura 288 px, no máximo a largura do painel) cobre parte do texto e tem as mesmas três listas e os mesmos menus "Vincular…" de hoje. Mudar um vínculo salva como o resto.
- **Divisor.** Borda arrastável entre o painel e o canvas, com cursor de redimensionar. Teclado: com o divisor focado, as setas esquerda e direita mudam em passos de 5%. Limites 30% e 50%.
- **Janela estreita (< 900 px).** O painel ocupa toda a área do Canvas e o divisor não aparece. O canvas continua montado por baixo, escondido, para não perder zoom e posição. Ao alargar a janela com o painel aberto, volta a dividir.
- **Fechar.** Botão ou Escape salvam o que está pendente e fecham; o canvas volta a ocupar a área toda, com o mesmo zoom e a mesma posição, e o foco volta ao card da nota.
- **Sem o X que descarta.** Quem digitou algo que não queria desfaz editando; não há mais "fechar sem salvar".
- **Erros e bordas.** Nota sem texto: continua válida e salva vazia, como hoje. Falha ao salvar (a action é local, então só se o app estiver bloqueado): como o Sagyou bloqueado esconde a tela, o painel não fica visível; ao desbloquear, o texto digitado antes do bloqueio já foi gravado pelo flush.
- **Textos (pt-BR).** Painel: "Editor da nota"; botão: "Fechar"; indicadores: "Salvando…" e "Salvo"; faixa: "Conexões"; divisor: "Redimensionar o painel da nota"; placeholder: "Escreva o conteúdo da nota...".

## Dados

Sem mudança no formato de notas, no SQLite, no backup nem no sync.

Um campo opcional novo em `UiPreferences`: `notePanelWidth?: number` (fração 0,3–0,5). É seguro: o campo é opcional, ausente = padrão, e um backup antigo sem ele não muda a escolha local. `normalizeUiPreferences` e `DEFAULT_UI_PREFERENCES` mudam junto, com teste de que o valor sobrevive a carregar e salvar e de que um valor inválido volta ao padrão.

## Telas

- **Canvas com painel aberto (janela larga).** Canvas à esquerda, painel `#16161a` à direita (borda neutra `#2b2b31`). Barra de cima do painel com "Fechar" à esquerda, o indicador "Salvo" e a faixa de Conexões na borda direita.
- **Gaveta de Conexões.** Superfície `#16161a`, borda neutra, sombra apenas para separar do texto (sem brilho colorido).
- **Janela estreita.** O painel cobre a área do Canvas.
- Segue `UI_DESIGN.md`: cores sólidas, sem opacidade baixa como preenchimento, sem neon, sem `animate-pulse`. Estados: vazio (placeholder), salvando e salvo. Acessibilidade: painel como região "Editor da nota", foco ao abrir e restaurado ao fechar, divisor com `role="separator"`, `aria-orientation="vertical"` e `aria-valuenow`, e Escape como descrito.

## Perguntas em aberto

(nenhuma)

## Ajuste de 2026-12-09 (depois da 1.16.0)

Pedido de Luis: o painel passa para a direita (era à esquerda), abre e fecha deslizando e o card clicado não ganha borda roxa. O destaque do card continua só para o resultado da busca.
