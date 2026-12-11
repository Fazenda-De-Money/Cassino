# 08 — Experiência Administrativa do CMS (`CMS_UX_STATUS = VERIFIED_LOCAL`)

- **Arquivos atualizados:** [BannerPreview.tsx](../../apps/backoffice/src/components/cms/BannerPreview.tsx), [ContentEditor.tsx](../../apps/backoffice/src/components/cms/ContentEditor.tsx) e [ContentHistory.tsx](../../apps/backoffice/src/components/cms/ContentHistory.tsx).
- **Melhorias entregues:**
  - `BannerPreview` ganhou alternância interativa de visualização (`Desktop + Mobile`, `Desktop (1280 px)` e `Mobile (390 px)`) mantendo texto puro sem HTML arbitrário.
  - Adicionados previews ao vivo de **Categoria** (`CategoryPreview`) e **Capa autorizada** (`CoverPreview` em `4:5` com referência `LIC-...` e rota) em `ContentEditor`.
  - Resultados de auditoria na trilha de versões (`ContentHistory`) traduzidos para PT-BR (`Sucesso`, `Negado`, `Erro`).
  - Workflow maker-checker (`DRAFT` -> `PENDING_REVIEW` -> `APPROVED` -> `PUBLISHED` -> `ARCHIVED`) preservado; validação em `cms-workflow.test.ts` (`8/8` aprovados).
