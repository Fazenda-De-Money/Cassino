# 05 — Módulos Integrados (CMS, Suporte, Preferências, Avatar, Notificações, Analytics)

| Módulo | Status | Evidência Principal |
|---|---|---|
| **CMS Persistente** | `VERIFIED_INTEGRATED` | `e2e-01-cms` (`28/28 PASS`): upload inválido rejeitado, rascunho fora do Player, maker-checker (`403 CMS_SELF_REVIEW_FORBIDDEN`), revalidação por tag, proxy same-origin sem `:4123`, variante mobile `w=390`, histórico/diff/rollback v3, persistência pós-reinício, revogação por licença (`404` na imagem e remoção do banner), fallback estático com Backoffice fora. |
| **Central de Suporte** | `VERIFIED_INTEGRATED` | `e2e-02-support` (`14/14 PASS`): criação OPEN, quarentena `423`, nota interna separada (`is_internal=1` nunca vaza ao Player), atribuição/fechamento RBAC V2, notificação de resposta e persistência pós-reinício. |
| **Preferências & Avatar** | `VERIFIED_INTEGRATED` | `e2e-03-preferences` (`11/11 PASS`): tema/sfx/favoritos no PAM, avatar privado fora de `public/`, isolamento alpha/beta pós-logout e pós-reload (`3284fc5a`), sincronização em outro dispositivo, `401` sem sessão. |
| **Notificações** | `VERIFIED_INTEGRATED` | `e2e-04-notifications` (`9/9 PASS`): opt-out `notifySupportReply=false`, leitura multi-sessão, persistência pós-reinício, isolamento por conta, contador server-side. |
| **Analytics & Monitoramento** | `VERIFIED_INTEGRATED` | `e2e-05` (`10/10`) + `e2e-07` (`13/13`): telemetria só com consentimento e epoch, `k=5` + supressão secundária, filtro `America/Sao_Paulo`, CSV sem formula injection + auditado, 7 serviços sem expor endpoints, `postgresql=UNKNOWN` com FC congelado, Redis `UNAVAILABLE`/`DEGRADED`/`HEALTHY`, série iniciada no boot (`4a43ac36`). |
