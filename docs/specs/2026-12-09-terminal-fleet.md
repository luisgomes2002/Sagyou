# Sessões de código: terminal com mais espaço, terminal comum e fundo transparente

Status: approved by Luis on 2026-12-09
Branch: feature/terminal-fleet

## Por quê

Na tela Sessões de código o terminal divide o espaço com a barra do app, as abas, o cabeçalho da
sessão, o inspetor e uma moldura própria. Para rodar um comando qualquer é preciso sair do Sagyou,
porque ele só abre agentes. E o visual não lembra um terminal de verdade.

## Objetivos

1. Mais espaço para o terminal.
2. Esconder e mostrar a barra do app, as abas e o inspetor quando quiser.
3. Abrir um terminal comum do PC, sem agente.
4. Visual parecido com um terminal do Linux.
5. Fundo do terminal com transparência, para ver o que está atrás do app.
6. Vários terminais na mesma tela, no estilo de um Arch com gerenciador de janelas.
7. Ver, durante a sessão de agente, o que ele está carregando e usando.

## Fora do escopo

- Trocar o terminal embutido pelo do sistema, ou um botão "Abrir no terminal do sistema".
- Escolher branch ou criar cópia temporária ao abrir o terminal (dá para fazer isso dentro dele).
- Escolher o shell, a fonte, o tamanho da letra ou o esquema de cores.
- Controlar o terminal comum pelo celular ou por MCP.
- Mudar o tamanho dos painéis (cada divisão é metade a metade).
- Painel de contexto no terminal comum, inclusive rodando `claude` dentro dele.
- Reabrir terminais depois de fechar o Sagyou.
- O app de celular.

## Decisões (de Luis)

- O terminal vazio roda comandos de verdade e é um terminal normal do PC, não necessariamente
  dentro de um projeto.
- A transparência vai na mesma entrega que o resto.
- O usuário escolhe o fundo do terminal: sólido, transparente ou fosco.
- A transparência vale também no Linux, testada em Docker e, se não bastar, no GitHub.
- Cada barra se fecha por um botão nela mesma; a barra do app não se fecha pelas abas do terminal.
- Visual "Arch customizado", com mais de um terminal na mesma tela como no Pop!_OS.
- Poucos botões: na barra das abas só um + para abrir outra.
- Lado a lado só arrastando; nada se divide sozinho.
- O destaque de foco do app inteiro fica discreto, e os terminais não usam a borda roxa.
- A barra lateral recolhida continua mostrando os ícones das telas e as cores dos projetos.
- Os atalhos ficam em "Como funciona" e numa barrinha perto dos terminais; a versão do app fica à
  vista.
- O painel de contexto ao vivo é só das sessões abertas por "Agente".

## Decisões do construtor (o agente decidiu; o humano pode mudar)

- O terminal continua embutido (xterm + node-pty): é o que permite abas, worktree, cartões de
  aprovação e saber quando a sessão termina.
- Shell no Windows: PowerShell 7 se estiver instalado, senão o Windows PowerShell. No Linux e no
  macOS: o `$SHELL` do usuário, senão `/bin/bash`.
- Começa na pasta do usuário; opcionalmente na pasta de código ativa de um projeto.
- No máximo 10 terminais comuns abertos ao mesmo tempo.
- O terminal comum não conta no número de sessões da barra lateral.
- Atalho para esconder e mostrar tudo: `Ctrl+Shift+F`. `Escape` não faz isso, porque o terminal o
  usa.
- Opacidade entre 50% e 100%, padrão 100% (opaco).
- Se a transparência de verdade quebrar redimensionar ou maximizar no Windows, usar o fundo
  fosco do Windows 11 (acrílico), que deixa ver o que está atrás desfocado. Se nenhum dos dois
  funcionar, a opção não aparece. Em qualquer desses dois casos, o resultado do protótipo é
  mostrado ao Luis antes de seguir.
- No Linux, o protótipo roda em Docker com um servidor X virtual e um compositor. Isso prova que a
  janela fica transparente e continua redimensionando nesse ambiente, não em todo desktop Linux;
  sem compositor, o fundo aparece escuro e opaco. Wayland não é coberto pelo teste, e a descrição da
  opção avisa que depende do ambiente gráfico.
- No macOS a opção não aparece: não há como testar.

## Comportamento

### Terminal comum

- "Nova sessão" passa a ter duas opções: **Agente** (o formulário de hoje, que continua o padrão) e
  **Terminal**.
- Em **Terminal**, um só campo, "Começar em": "Minha pasta de usuário" (padrão) ou uma pasta de
  código ativa de um projeto não arquivado ("<projeto> — <pasta>"). Botão **Abrir terminal**.
- Cada um vira uma aba "Terminal 1", "Terminal 2"… com o nome da pasta inicial embaixo.
- `exit` encerra e a aba some. O botão **Fechar terminal** pergunta antes: "Fechar este terminal? O
  que estiver rodando nele será encerrado."
- Trocar de aba ou de tela não fecha nem apaga o conteúdo. Esconder o Sagyou na bandeja mantém os
  terminais rodando. Encerrar o Sagyou (Sair, atualização, desligar o PC) encerra todos.
- Com o Sagyou bloqueado por senha, o terminal continua rodando, mas não aceita nada digitado e não
  aparece.
- Sem MCP, cartões de aprovação, worktree, handoff, histórico de execuções ou cronômetro. Escreve
  direto onde o usuário mandar, como qualquer terminal do PC.
- A saída e os comandos não vão para log, memória, backup nem sync. O log de diagnóstico registra
  só abrir e fechar, com o identificador e o código de saída.
- Erros: pasta que não existe mais → "Essa pasta não existe neste PC."; shell não abre → "Não foi
  possível abrir o terminal."; décimo primeiro → "Limite de 10 terminais abertos. Feche um para
  abrir outro."
- Segurança: a tela nunca escolhe o programa nem uma pasta livre. O processo principal escolhe o
  shell e só aceita a pasta do usuário ou uma pasta de código ativa do projeto informado.

### Mais espaço e barras escondidas

- O terminal ocupa a área toda, sem margem, moldura, cantos arredondados nem a barra com três
  bolinhas.
- O cabeçalho da sessão vira uma linha só (título, estado, executor, projeto, ações).
- Na barra das abas há só as abas e o **+** (nova sessão). A aba de um terminal comum tem um ×
  para fechá-lo.
- A barra do app se recolhe por **Recolher barra**, no rodapé dela, e vira uma coluna estreita com
  os ícones das telas ligadas, a busca e uma bolinha com a cor de cada projeto (o nome aparece ao
  passar o mouse). Vale em todas as telas e é lembrado neste PC.
- O painel de detalhes (» no cabeçalho dele) se fecha nele mesmo e deixa uma faixa fina para voltar.
- `Ctrl+Shift+F` esconde tudo, inclusive a coluna de ícones, as abas e o cabeçalho; apertado de
  novo, volta ao que estava.
- Com tudo escondido fica um botão pequeno **Mostrar barras** no canto superior direito, que diz
  "· 1 aguardando" quando uma sessão pede resposta.
- Cartões de aprovação e perguntas do agente **nunca** ficam escondidos.
- Esconder tudo vale só na tela Sessões de código.
- A escolha é lembrada neste PC.
- Esconder ou mostrar não fecha nem recria o terminal: ele só se ajusta ao novo tamanho.

### Visual

- Vale para os terminais de agente, os comuns e os dos servidores Remote Control.
- Fonte monoespaçada já instalada no PC (preferindo as de Linux), 13 px, linhas mais juntas.
- Fundo escuro liso e as 16 cores ANSI sóbrias, no estilo do terminal do GNOME.
- **Copiar** continua disponível por botão; `Ctrl+Shift+C` copia a seleção. `Ctrl+C` continua
  interrompendo o programa.

### Fundo do terminal

- Em Configurações → Aparência: **Fundo do terminal** (Sólido, o padrão; Transparente; Fosco) e
  **Opacidade do fundo** (50% a 100%), que muda na hora quando o fundo já está em uso.
- Transparente existe no Windows e no Linux; Fosco (acrílico) só no Windows 11 22H2 ou mais novo,
  com o que está atrás desfocado. No macOS a opção não aparece.
- Cada escolha diz o que esperar. No Windows, o Transparente avisa que a janela pode não
  redimensionar pela borda nem encaixar nas laterais; no Linux, que depende do ambiente gráfico.
- Trocar o fundo exige reiniciar: "Reinicie o Sagyou para aplicar.", com **Reiniciar agora** e
  **Depois**. Havendo sessões, terminais ou servidores rodando, a confirmação diz quantos serão
  encerrados. Nada é reiniciado sozinho; se não der para salvar, não reinicia.
- Só o fundo atrás dos terminais deixa ver através, com uma sessão na tela. O texto, as barras, as
  outras telas e a tela de bloqueio continuam opacos.
- Com **Sólido**, a janela é criada como sempre foi.

### Lado a lado

- Arrastar a aba de uma sessão de agente ou de um terminal para a esquerda, a direita, o topo ou a
  base do que está na tela divide aquele painel ali. Uma marca mostra o lugar antes de soltar.
- Nada se divide sozinho: abrir uma sessão nova mostra só ela.
- No máximo 6 painéis. Há um espaço de 8 px entre eles; o ativo tem uma borda cinza um pouco mais clara. Com a transparência
  ligada, o espaço também deixa ver o que está atrás.
- Cada painel tem uma linha com o nome. Arrastá-la muda o painel de lugar; soltá-la nas abas o tira
  da divisão, sem encerrar a sessão. Com tudo escondido, a linha some.
- Escolher uma aba que não está na divisão mostra só ela; escolher uma que está traz a divisão de
  volta. A divisão vale enquanto o Sagyou está aberto.
- Atalhos, com uma divisão na tela: `Alt`+setas muda o painel ativo; `Ctrl+Shift+Enter` abre mais um
  terminal comum à direita; `Ctrl+Shift+M` amplia o painel ativo e volta.
- Cartões de aprovação e perguntas aparecem dentro do painel da sessão que os pediu. O painel de
  detalhes mostra a sessão de agente ativa.
- As abas dos servidores Remote Control continuam sozinhas na tela, fora da grade.
- Prompt colorido `[usuario@pc pasta]$` nos terminais comuns do Windows. Se o `$PROFILE` do
  PowerShell já define um prompt próprio, ele vale. No Linux o shell do usuário não é alterado.

### Contexto ao vivo

- O painel de detalhes da sessão de agente se atualiza sozinho enquanto ela roda (a cada poucos
  segundos).
- Com **Claude Code**: modelo; arquivos `.md` de instruções carregados; arquivos `.md` lidos; quantas
  skills estão disponíveis e quais foram usadas; servidores MCP conectados e quantas chamadas cada um
  recebeu.
- Com **Codex**: o modelo; as outras linhas dizem "O Codex não registra isso de forma legível."
- Com **OpenCode**: "não informado pelo harness".
- Antes da primeira resposta: "aguardando a primeira resposta". Se o registro do CLI mudar de
  formato ou não puder ser lido, a linha diz "não informado", sem erro.
- A fonte é o registro que o próprio CLI grava. O Sagyou tira dele só nomes e caminhos, nunca o
  conteúdo, e não guarda, não sincroniza e não escreve isso em log.

### Destaque de foco

- Em todo o app, o foco do teclado é uma linha neutra de 1 px (antes, 3 px roxos).
- Com **Alto contraste** ligado, o destaque forte continua.
- Na área dos terminais não há contorno: o cursor já mostra onde se digita.

### Atalhos e versão

- Embaixo dos terminais, uma linha baixa mostra os atalhos que valem no momento: sempre esconder
  tudo e copiar; com a tela dividida, os de painel; com outra sessão aberta e sem divisão, "Arraste
  uma aba para dividir a tela". Com tudo escondido, a linha também some.
- "Como funciona" → Sessões de código → **Atalhos de teclado** lista todos, da mesma fonte.
- A barra de título mostra a versão ao lado do nome (`Sagyou v1.17.0`), em todas as telas.

### Procurar atualização

- Ao lado da versão, na barra de título, um ícone **Procurar atualização**; a resposta aparece ao
  lado: "Procurando…", "Você já está na versão mais recente", "Há uma versão nova" (o aviso de
  atualização de sempre aparece), "Não foi possível verificar" ou, fora do app instalado, "Só no app
  instalado".
- Configurações → Sistema → Atualizações tem o mesmo, como botão, no app instalado.
- A verificação automática ao abrir continua igual.

## Dados

Sem mudança no banco, no backup nem no sync. Novas chaves opcionais em `desktop-prefs.json` (só
deste PC): o que está escondido na tela de sessões, se o fundo é
transparente e a opacidade. Arquivo
sem essas chaves, ou ilegível, usa os padrões (tudo visível, opaco). Terminais comuns não são
gravados em lugar nenhum.

## Telas

- **Nova sessão**: seletor Agente / Terminal no topo; o título e o texto sobre worktree e MCP
  aparecem só em Agente. Em Terminal: "Um terminal comum deste PC. O que você rodar vale direto nos
  seus arquivos."
- **Sessões de código**: abas, botões de mostrar/esconder, cabeçalho de uma linha, terminal até as
  bordas.
- **Configurações → Aparência**: a chave e o controle de opacidade.
- Botões com rótulo acessível, foco visível, textos em pt-BR, conforme `UI_DESIGN.md`. A
  transparência é a exceção pedida à regra de não usar opacidade como preenchimento.
- "Como funciona", `CLAUDE.md`, `GUIDE.md` e `README.md` atualizados na mesma branch.

## Perguntas em aberto
