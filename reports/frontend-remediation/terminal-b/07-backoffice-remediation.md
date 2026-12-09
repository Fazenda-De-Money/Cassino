# Remediação Visual e Funcional do Backoffice (`TB-HIGH-004`, `TB-HIGH-005`, `TB-HIGH-006`, `TB-HIGH-007`)

## Mudanças Implementadas (Commits `7a9eedd4`, `0718dd07`, `44112648`, `c7be81c6`)

1. **Página 404 real (`apps/backoffice/src/app/not-found.tsx` — `TB-HIGH-006`)**:
   - Criado componente oficial usando `BRAND.assets.symbol` e retorno seguro para `/backoffice` e `/login`.
   - Validado em Playwright contra `http://127.0.0.1:3523/rota-inexistente-f02`: resposta HTTP **404** com heading `"Página não encontrada no Backoffice"`.
2. **Mascaramento de E-mails em `/backoffice/users` (`TB-MED` minimização de dados)**:
   - Adicionado `maskEmail(email)` em `apps/backoffice/src/app/backoffice/users/page.tsx` mascarando parte local (`ad***@lab.igaming.test`) na tabela, no título do painel de revisão e na descrição do modal Maker-Checker.
   - Validado na tabela renderizada em `/backoffice/users`: `hasMasked: true`, `leaksPlainEmailInTable: false`.
3. **Catálogo, Conteúdo e Relatórios (`TB-HIGH-004`, `TB-HIGH-005`)**:
   - Detalhados respectivamente em `11-catalog-classification.md`, `08-cms-preview-architecture.md` e `10-analytics-preview-and-privacy.md`.
4. **CLI de Seed & Boot Secret (`TB-HIGH-007`)**:
   - **Não alterado diretamente** pelo Terminal B pois `apps/backoffice/src/db/seed*.ts` e `apps/backoffice/src/lib/security/jwt.ts` são de propriedade exclusiva do Terminal A (ver `16-handoff-terminal-a.md`). Contorno local documentado com variáveis de ambiente completas (`IGC_DB_PATH=/tmp/frontend-02-pam.db`, `IGC_JWT_SECRET`, `IGC_LAB_TOTP_SEED`).

## Autenticação MFA Admin Validada

- Login real de `admin.one@lab.igaming.test` com verificação TOTP (`CORE_ZERO_LAB_TOTP_V1`) redirecionou com sucesso para `http://127.0.0.1:3523/backoffice` (`mfaPassed: true`, `0` erros de página).
