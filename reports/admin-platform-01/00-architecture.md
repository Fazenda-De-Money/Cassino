# ADMIN-PLATFORM-01 — Arquitetura (Terminal C)

Base: INTEGRATION-RC-02 `9c7342fd` · branch `feat/admin-platform-01` · sem push, sem merge, sem deploy, `REAL_MONEY_ENABLED=false`.

## Visão geral

```
Backoffice (Next 16, :4023)                                  Player (Next 16, :4022)
 ├─ /backoffice/content  ── API admin /api/v1/admin/content/* ─┐
 │    (editor, preview, workflow, histórico, diff, rollback)   │  PAM SQLite (pam.db)
 │                                                             ├─ cms_items / cms_versions / cms_assets
 │                                                             └─ audit_logs (cadeia de hash existente)
 ├─ /backoffice/reports ── /api/v1/admin/{analytics,reports}/* ─── analytics.db (SQLite separado, WAL)
 │                                                                    ↑ eventos via BFF interno
 ├─ /api/v1/internal/content/published  ◄── fetch 400 ms, cache 60 s + tag ── home SSR / /ajuda
 ├─ /api/v1/internal/content/assets/:id ◄── proxy same-origin /api/cms/asset/:id
 ├─ /api/v1/internal/analytics/events   ◄── /api/telemetry ◄── beacon (navegador)
 └─ publicar/arquivar ── POST /api/internal/cms/revalidate (Player) ── revalidateTag + revalidatePath
```

## Decisões

| Decisão | Motivo |
|---|---|
| Tabelas do CMS no PAM, criadas de forma aditiva e idempotente pelo módulo (`ensureCmsSchema`) | Proibido alterar bootstrap/migrations centrais; reaproveita transação, backup e `audit_logs` encadeado. |
| Analytics em `analytics.db` separado | Não sobrecarrega o banco transacional; retenção/agregação independentes. |
| Player consome por BFF interno (segredo compartilhado existente) | Sem nova superfície pública; drafts nunca saem do servidor (snapshot só com PUBLISHED dentro da janela). |
| Imagens re-encodadas em WebP (sharp), servidas por proxy same-origin | Remove metadados, garante formato, CSP do Player inalterada, URL/porta do Backoffice nunca chegam ao navegador. |
| Validação dupla (Backoffice e Player) | Defesa em profundidade: texto sem `<>`, links só internos allowlisted, IDs de imagem com variante. |
| Gráficos em SVG/CSS próprios só no Backoffice | Sem dependência nova; nenhum código de dashboard no bundle público (verificado no build). |
| Capacidades → permissões com fail-closed | Autorização no servidor; UI só esconde botões. Mapa interino até integrar SECURITY-03 (ver 04). |
| Marca travada em `config/brand.ts` | Nome, arquivos e paleta atuais; painel não aceita outro nome, cor fora da paleta, CSS ou JS. |

## O que NÃO foi tocado
Bootstrap central, RBAC, MFA, autenticação, middleware/proxy compartilhado, migrations de segurança, CSP, arquivos do Terminal B (suporte, chamados, preferências, avatar, notificações), Financial Core e Game Engine.
