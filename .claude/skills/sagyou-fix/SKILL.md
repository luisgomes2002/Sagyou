---
name: sagyou-fix
description: Use quando algo no Sagyou está quebrado ou se comporta errado (teste falhando, erro, dado errado, bug reportado), antes de propor ou fazer qualquer correção.
argument-hint: "[o que está quebrado]"
---

# Sagyou: corrigir um bug

Bug: $ARGUMENTS

**Sem correção sem causa raiz, e sem causa raiz sem evidência.** Detalhes em `docs/workflow.md` → Disciplina de bug.

Se o bug tem task no Sagyou, ligue o cronômetro dela agora e pare no PR ou quando você parar.

## 1. É mesmo um fix?
Se corrigir exige mudar formato de dado persistido, criar tela ou comportamento que ninguém especificou, é feature: vá para `/sagyou-spec`. Senão, crie a branch `fix/<slug>` a partir de `origin/develop`. Só um bug urgente que não pode esperar o que já está na `develop` vira `hotfix/<slug>` a partir de `origin/main`, com PR para a `main` e o PATCH do app (veja `docs/workflow.md`); pergunte ao humano antes de escolher hotfix.

## 2. Reproduza e reúna evidência
- **Passos exatos, esperado vs. obtido**, e se acontece sempre.
- Mudanças recentes: `git log --oneline -15` e o diff da área.
- Console do DevTools (renderer) e saída do processo main; para dados, o estado real no SQLite/`userData` (só leitura, e nunca em cima de dados do usuário sem cópia).

## 3. Causa raiz
Enuncie uma hipótese: "X é a causa porque <evidência>". Teste com a menor verificação possível, uma variável por vez. Se errou, nova hipótese a partir da nova evidência; não empilhe correções.

## 4. Corrija, teste primeiro
1. Escreva o teste que falha **por causa do bug**, na camada mais baixa que o mostra, e veja-o falhar. (Em confinamento de caminho, o arquivo fora da raiz precisa existir de verdade.)
   **Bug que vem de repetição ou sobreposição** (clique duplo, o agente repetindo a chamada MCP, lote de sync recebido de novo, pedido do celular reenviado, duas janelas): o teste repete a ação ou a dispara junto e falha no efeito duplicado (dois lançamentos, tempo contado duas vezes, dívida baixada duas vezes), não roda a ação uma vez só.
2. Faça a correção mínima na origem, não onde o sintoma aparece. Veja o teste passar e rode a suíte inteira no PC.
3. **Deixe uma barreira, não só um remendo.** O teste do passo 1 fica. Se o erro é um padrão que alguém pode escrever de novo em outro lugar, acrescente o que pega o padrão (uma regra do ESLint, um teste que varre o código, uma regra do `archcheck`, um helper que torna o jeito certo o mais fácil) ou diga no PR por que não. **Teste que falha uma vez e passa sozinho** é bug no teste ou no que ele usa: ache a causa, nunca só rode de novo; se não der agora, abra uma task com o que viu.
4. A correção muda um contrato entre partes (o `@sagyou/core` que desktop e celular usam, uma rota do Worker e seus clientes, um canal IPC e o preload, os textos copiados entre core e Worker)? Ajuste os dois lados na mesma branch e no mesmo PR, e atualize `CLAUDE.md`/`GUIDE.md` se a regra escrita lá mudou.

**Três correções tentadas e ainda quebrado: pare.** O desenho provavelmente está errado; conte ao humano o que aprendeu em vez de tentar a quarta.

## 5. Termine
Commite `fix(<escopo>): <o quê>`. O corpo do PR ganha a seção "Causa raiz": causa, evidência e o teste que a prova. Depois **siga direto para a skill `sagyou-review`**, que segue para `sagyou-pr`.
