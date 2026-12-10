## Summary
<!-- O que muda para quem usa o Sagyou. Link da spec e do plano; em fix, a causa raiz abaixo. -->
- Spec:
- Plano:

## Dados persistidos
<!-- Muda schema SQLite, backup, normalização ou arquivos em userData? -->
- Muda formato persistido: sim / não
- Migração / compatibilidade com dados existentes: <!-- ou "n/a" -->

## Versão
<!-- Regra em docs/workflow.md (SemVer por app). Doc/CI/testes: "não muda".
     PR para a develop: não muda. PR chore/release-… ou hotfix: a versão nova de cada app.
     PR de release (develop → main): faça o merge com "Create a merge commit", nunca squash nem rebase. -->
- Desktop: <!-- ex.: 1.0.0 → 1.0.1 (PATCH: …) ou não muda -->
- Celular: <!-- ex.: 0.0.1 → 0.1.0 (MINOR: …) ou não muda -->

## Testes
<!-- Comandos que rodaram nesta branch e o resultado. -->
- [ ] `npm run typecheck`
- [ ] `npm test`:
- [ ] `npm run lint` sem erro novo
- [ ] Verificado no app (`npm run dev`): <!-- se a mudança é visível ou toca Electron/PTY -->

## Causa raiz (só em fix)
<!-- Causa, evidência e o teste que falhava antes da correção. -->

## Decisões e pendências
<!-- Decisões tomadas no build que diferem do plano e achados menores adiados. -->

## Checklist do revisor
- [ ] Revisado por alguém além do autor
- [ ] Se mexe em dados persistidos: `CLAUDE.md`/`GUIDE.md` atualizados
