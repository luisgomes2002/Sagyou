# Sessões de código: várias divisões ao mesmo tempo

Status: approved by Luis on 2026-12-10
Branch: feature/divisoes-terminais

## Por quê

A spec `2026-12-09-terminal-fleet.md` trouxe a tela dividida e o terminal comum, mas o app guarda
**uma** divisão só. Dividir outra sessão joga fora a divisão que existia. Quem trabalha em mais de
um projeto precisa remontar a tela a cada troca.

## Objetivos

Manter várias divisões, cada uma como foi montada. Exemplo: A com os terminais de dois projetos, B
com o Claude e um terminal comum de outro projeto, C com três terminais.

## Fora do escopo

- Reabrir terminais ou divisões depois de fechar o Sagyou.
- Mudar o tamanho dos painéis.
- Dar nome ou cor a uma divisão.
- A mesma sessão em duas divisões.
- Dividir com um servidor Remote Control.

## Decisões (de Luis)

- Ter várias telas divididas sem uma desfazer a outra.

## Decisões do construtor (o agente decidiu; o humano pode mudar)

- Não há botão nem tela de "layouts": a divisão continua sendo criada arrastando uma aba.
- Cada sessão pertence a no máximo uma divisão.
- O limite de 6 painéis vale por divisão. Não há limite de divisões.
- As abas de uma mesma divisão ficam juntas, para dar para ver quem está com quem.

## Comportamento

- Arrastar uma aba para a borda de uma sessão que está sozinha cria uma divisão nova. As outras
  não mudam.
- Escolher uma aba de uma divisão mostra aquela divisão, com esse painel ativo. Escolher uma aba
  fora de todas mostra só ela.
- Arrastar para a divisão B uma sessão que está na A a move para B. A continua com o que sobrou.
- Divisão com menos de dois painéis deixa de existir; a sessão que sobrou fica sozinha.
- Soltar a linha de um painel nas abas o tira da divisão, sem encerrar a sessão.
- Sessão encerrada (`/exit`, `exit`, fechar) sai da divisão dela.
- Sétimo painel: "No máximo 6 painéis." e nada muda.
- `Ctrl+Shift+Enter` abre o terminal na divisão que está na tela.
- `Ctrl+Shift+M` (ampliar) vale para a divisão na tela. Trocar de divisão volta ao tamanho normal.
- `Alt+setas` anda só dentro da divisão na tela.
- Um cartão de aprovação numa divisão que não está na tela marca a aba como aguardando, como hoje.
- Trocar de aba, de divisão ou de tela do app não fecha nem recria terminais.
- As divisões valem enquanto o Sagyou está aberto.

## Dados

Sem mudança de dados. As divisões ficam só na memória, como a divisão única de hoje.

## Telas

- Na barra das abas, as abas de uma divisão ficam lado a lado dentro de um contorno cinza. O grupo
  fica na posição da primeira aba dele. Abas sozinhas continuam como hoje.
- A ordem exibida é a usada pelo `Alt+número` (spec `2026-12-10-atalhos-teclado.md`).
- "Como funciona" → Sessões de código explica as várias divisões.

## Perguntas em aberto

Nenhuma.
