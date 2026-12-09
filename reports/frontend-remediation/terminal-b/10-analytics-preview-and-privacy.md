# Preview Analítico Agregado & Privacidade (`/backoffice/reports`)

## Remediação de `TB-HIGH-005` (`Commit 44112648`)

- **Fontes preservadas:** a primeira seção de `apps/backoffice/src/app/backoffice/reports/page.tsx` continua consultando exclusivamente `GET /api/v1/admin/dashboard` (dados reais do PAM SQLite e sondas loopback reais).
- **Preview sintético separado:** criado `apps/backoffice/src/lib/preview/analytics-fixtures.ts` (`SYNTHETIC_ANALYTICS_SNAPSHOTS`) com períodos `today`, `7d`, `30d` e `custom`, marcado explicitamente com badge `PREVIEW SINTÉTICO · NON-PRODUCTION`.
- **10 KPIs agregados cobertos:**
  1. Usuários cadastrados
  2. Sessões ativas
  3. Acessos agregados
  4. Páginas mais visitadas
  5. Demonstrações mais acessadas
  6. Disponibilidade dos serviços
  7. Falhas de autenticação
  8. Erros da aplicação
  9. Incidentes de segurança
  10. Tempo de resposta p95
- **Minimização de dados:** zero rastreamento individual de usuários, zero eventos invasivos e zero escrita de telemetria sintética em banco.

## Verificação Playwright (`:3523`)

- Seleção interativa do filtro `30d` validada: `hasSyntheticBadge: true`, `hasAll10Kpis: true`, `pageErrors: []`. Screenshot: `screenshots/10-backoffice-reports.png`.
