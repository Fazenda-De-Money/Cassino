# 04 — Sistema Persistente de Notificações Operacionais (`PLAYER-SERVICES-01`)

## 1. Escopo Ético e Operacional
- A tabela `player_notifications` restringe `type` exclusivamente a 5 categorias operacionais via `CHECK`:
  1. `SUPPORT_REPLY` (resposta pública da equipe ao chamado)
  2. `TICKET_STATUS` (mudança de status no chamado)
  3. `SECURITY_CHANGE` (eventos de segurança)
  4. `ACCOUNT_UPDATE` (atualização cadastral)
  5. `INSTITUTIONAL_NOTICE` (aviso institucional autorizado)
- **Bloqueio de estímulos comerciais:** não existe endpoint, tipo ou automação para promoções, bônus ou incentivo a depósitos/apostas.

## 2. Ciclo de Vida e Endpoints
- Estados em SQLite: `UNREAD`, `READ` (com `read_at`), `ARCHIVED` (com `archived_at`).
- Deduplicação idempotente por `idx_player_notif_dedup` (`(user_id, dedup_key)`).
- Rotas PAM/BFF:
  - `GET /api/pam/notifications?status=&type=&page=&pageSize=`: retorna `{ items, unreadCount, page, pageSize, total }` (por padrão oculta `ARCHIVED`).
  - `PATCH /api/pam/notifications/[id]`: altera status para `READ`, `UNREAD` ou `ARCHIVED` validando `existing.user_id === actor.id`.
  - `POST /api/pam/notifications/read-all`: marca todas as notificações `UNREAD` da conta como `READ`.
- **Respeito às preferências:** `insertTicketNotification` consulta `player_account_preferences` (`notify_support_reply` / `notify_ticket_status`) antes de inserir notificações de chamados.
- **UI Conectada:** `NotificationsSection.tsx` exibe contador real, abas por status, filtro por tipo operacional e paginação; `ShellA.tsx` exibe badge real de `unreadCount` quando `canonical && actor`.
