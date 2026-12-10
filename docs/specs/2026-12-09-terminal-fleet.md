# Sessões de código: terminal com mais espaço, terminal comum e fundo transparente

Status: draft (as seções "Lado a lado" e "Contexto ao vivo" aguardam aprovação; o resto foi aprovado por Luis on 2026-12-09)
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
- Arrastar painéis para reordenar ou mudar o tamanho deles.
- Painel de contexto no terminal comum, inclusive rodando `claude` dentro dele.
- Reabrir terminais depois de fechar o Sagyou.
- O app de celular.

## Decisões (de Luis)

- O terminal vazio roda comandos de verdade e é um terminal normal do PC, não necessariamente
  dentro de um projeto.
- A transparência vai na mesma entrega que o resto.
- A transparência vale também no Linux, testada em Docker e, se não bastar, no GitHub.
- Cada barra se fecha por um botão nela mesma; a barra do app não se fecha pelas abas do terminal.
- Visual "Arch customizado", com mais de um terminal na mesma tela como no Pop!_OS.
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
- Cada barra tem o próprio botão: a barra do app (« no topo dela), o painel de detalhes (» no
  cabeçalho dele) e as abas (**Esconder abas**). Fechada, a barra do app deixa uma faixa fina com »;
  o cabeçalho da sessão ganha **Mostrar detalhes** e **Mostrar abas**.
- `Ctrl+Shift+F` esconde tudo (as três e o cabeçalho); apertado de novo, mostra tudo.
- Com tudo escondido fica um botão pequeno **Mostrar barras** no canto superior direito. Com alguma
  sessão pedindo resposta e as abas escondidas, o botão diz "· 1 aguardando".
- Cartões de aprovação e perguntas do agente **nunca** ficam escondidos.
- Vale só na tela Sessões de código; nas outras a barra do app aparece normalmente.
- A escolha é lembrada neste PC.
- Esconder ou mostrar não fecha nem recria o terminal: ele só se ajusta ao novo tamanho.

### Visual

- Vale para os terminais de agente, os comuns e os dos servidores Remote Control.
- Fonte monoespaçada já instalada no PC (preferindo as de Linux), 13 px, linhas mais juntas.
- Fundo escuro liso e as 16 cores ANSI sóbrias, no estilo do terminal do GNOME.
- **Copiar** continua disponível por botão; `Ctrl+Shift+C` copia a seleção. `Ctrl+C` continua
  interrompendo o programa.

### Fundo transparente

- Em Configurações → Aparência: chave **Fundo transparente no terminal** (desligada por padrão) e o
  controle **Opacidade do fundo** (50% a 100%), que muda na hora quando a chave está em uso.
- Ligar ou desligar a chave exige reiniciar: "Reinicie o Sagyou para aplicar." com **Reiniciar
  agora** e **Depois**. Havendo sessões, terminais ou servidores rodando, o aviso diz quantos
  serão encerrados e pede confirmação. Nada é reiniciado sozinho.
- Só o fundo da área do terminal fica transparente. O texto e todo o resto do Sagyou continuam
  opacos, inclusive a tela de bloqueio.
- Com a chave desligada, a janela é criada exatamente como hoje.
- Antes de construir, um protótipo no Windows e outro no Linux conferem: redimensionar pelas
  bordas, maximizar/restaurar, encaixar nas laterais e minimizar. A opção só entra na plataforma em
  que tudo isso continuar funcionando. A documentação do Electron diz que janelas transparentes não são redimensionáveis.

### Lado a lado

- Um botão **Lado a lado** nas abas liga e desliga. Desligado (padrão), é uma sessão por vez, como
  hoje. A escolha é lembrada neste PC.
- Ligado, as sessões de agente e os terminais comuns aparecem juntos e dividem o espaço sozinhos: 1
  ocupa tudo; 2 ficam lado a lado; 3, um grande à esquerda e dois empilhados à direita; 4, em quatro
  partes; 5 e 6, em três colunas. A partir do sétimo, os outros ficam nas abas e entram no lugar do
  ativo ao serem clicados.
- Há um espaço de 8 px entre os painéis. O ativo tem borda roxa; os outros, borda discreta. Com a
  transparência ligada, o espaço entre eles também deixa ver o que está atrás.
- Cada painel tem uma linha com o nome e um × para fechar (só nos terminais comuns, com a mesma
  confirmação). Com tudo escondido, a linha some.
- Atalhos: `Alt`+setas muda o painel ativo; `Ctrl+Shift+Enter` abre mais um terminal comum na pasta
  do usuário; `Ctrl+Shift+M` amplia o painel ativo e volta.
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

## Dados

Sem mudança no banco, no backup nem no sync. Novas chaves opcionais em `desktop-prefs.json` (só
deste PC): o que está escondido na tela de sessões, se o lado a lado está ligado, se o fundo é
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
