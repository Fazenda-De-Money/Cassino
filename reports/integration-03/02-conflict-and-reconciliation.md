# 02 — Resolução de Conflitos e Reconciliação

## Merges Executados

| Merge | Origem | Conflitos | Nota |
|---|---|---|---|
| `02bcd7b7` | `PLAYER-SERVICES-01` (`99eb87d8`) sobre `SECURITY-03` (`07a6d9d5`) | `0` textuais | Reconciliação semântica feita em commits próprios |
| `58bc2ca6` | `ADMIN-PLATFORM-01` (`d223d78e`) | `0` bloqueantes | Mesclagem automática em `apps/player/src/app/layout.tsx` e `apps/backoffice/package.json` (`sharp`) |

## Reconciliações Semânticas Aplicadas (20 Commits de Código)

1. **Permissões V2 e RBAC (`fb80c3d0`, `48209e06`, `4cab8f8d`, `65e78527`, `35c8d2bc`):** remoção das permissões interinas de suporte/CMS/analytics/PAM; fechamento autorizado por `admin:support:close` sem exigir `assign`; teto estático impedindo conceder `admin:analytics:read` ao `SUPPORT`.
2. **Privacidade e Telemetria Consentida (`49b362e3`, `ca441af9`, `bf2e3031`, `e56d279e`, `45cae7a7`, `8fe804bc`):** `analytics_opt_in` validado no servidor com `epoch` (revogação/logout/troca geram `204 STALE_EPOCH`/`NOT_GRANTED`); seed inicia com `0`; toggle em Preferências reavalia consentimento; supressão secundária contra inferência por complemento; `reportNavigationError` aguarda consentimento em curso (`inflightConsent`).
3. **Isolamento, MFA, CMS e CSP (`8d5b52e5`, `d41b8169`, `92f06093`, `723c1255`, `3284fc5a`, `4a43ac36`, `4769dafa`):** migração/rotação MFA sem segredo em claro no SQLite; Home e `/ajuda` por requisição sob CSP nonce (cache só nos dados CMS); revogação de imagem CMS por segurança/privacidade/licença; isolamento de tema por dono após reload; amostragem dos 7 serviços iniciada no `instrumentation.ts`; extração de `cms/constants.ts` removendo sonda `eval` do Zod no bundle cliente sob CSP.
4. **Acessibilidade (`c9aa33a4`, `fdcc85b1`):** contraste WCAG AA no tema claro (`var(--primary-foreground)` e `AlertBanner` opaco) e rolagem horizontal focável sem overflow mobile em `/backoffice/reports`.
