# 09 — Integração da Marca no CMS

- `AUTHORIZED_BRAND` (`apps/backoffice/src/lib/cms/constants.ts`), `apps/player/src/lib/server/cms.ts`, `apps/player/src/lib/cms/types.ts` e `BannerPreview.tsx` atualizados para a identidade autorizada `NobreBet` (nome, chaves de assets e paleta).
- Testes automatizados `cms-workflow.test.ts` e `cms-published-content.test.ts` aprovados garantindo: validação estrita de nome/paleta, bloqueio de HTML/JS/links externos/títulos em quarentena, maker-checker, versionamento, rollback, agendamento e **fallback estático NobreBet** quando o CMS está indisponível.
- Versões históricas anteriores não foram reescritas.
