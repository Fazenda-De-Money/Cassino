# 01 — Arquitetura da Central de Suporte (`PLAYER-SERVICES-01`)

## 1. Modelo Relacional Aditivo
Definido em `apps/backoffice/src/db/migrations/player-services-01.sql` e aplicado de forma idempotente via `ensurePlayerServicesSchema(db)` (`apps/backoffice/src/db/migrations/player-services-01.ts`):

- `support_tickets`: `id`, `protocol_code` (`UNIQUE`), `user_id`, 7 categorias (`ACCESS_ISSUE`, `MY_ACCOUNT`, `SECURITY`, `TECHNICAL_ERROR`, `PRIVACY`, `SUGGESTIONS`, `OTHER`), 5 estados (`OPEN`, `IN_PROGRESS`, `WAITING_USER`, `RESOLVED`, `CLOSED`), prioridade (`LOW`, `MEDIUM`, `HIGH`, `URGENT`), `assigned_to`, `idempotency_key` (`UNIQUE(user_id, idempotency_key) WHERE NOT NULL`), `reopened_count`, `created_at`, `updated_at`, `resolved_at`, `closed_at`.
- `support_messages`: mensagens públicas (`is_internal = 0`) e notas internas (`is_internal = 1`).
- `support_attachments`: metadados privados sem URL pública; registra `storage_key` UUID, `sha256`, `scan_status` e `quarantine_status`.
- `support_assignments`: histórico de atribuição de responsáveis.
- `support_status_history`: trilha de transições de status (`from_status -> to_status`).
- `support_audit_events`: tabela protegida por triggers SQL `trg_support_audit_no_update` e `trg_support_audit_no_delete` (`IMMUTABLE_SUPPORT_AUDIT`).

## 2. Isolamento de Titularidade e Máquina de Estados
- **Identidade confiável:** todas as rotas PAM derivam `auth.actor.id` da sessão autenticada e rejeitam `userId`/`ownerId` divergentes em `forwardAuthenticatedPam`.
- **Rate limit e idempotência:** `createPlayerTicket` limita a criação a 5 chamados por hora por `user_id` (HTTP 429 `TICKET_RATE_LIMITED`) e deduplica pelo índice parcial `(user_id, idempotency_key)`.
- **Notas internas isoladas:** `getPlayerTicketDetail` filtra `m.is_internal = 0` diretamente em SQL.
- **Reabertura controlada:** `transitionPlayerTicketStatus` limita a `MAX_PLAYER_REOPEN_COUNT = 3` (HTTP 409 `REOPEN_LIMIT_EXCEEDED`).

## 3. Rotas e BFF
- Player UI: `/account/support` (`SupportSection.tsx` + `SupportTicketsPanel.tsx`), `/account/support/new` (`SupportNewTicketForm.tsx`), `/account/support/[id]` (`SupportTicketDetail.tsx`).
- Player BFF: `/api/pam/support/tickets`, `/api/pam/support/tickets/[id]`, `/api/pam/support/tickets/[id]/messages`, `/api/pam/support/tickets/[id]/attachments`, `/api/pam/support/tickets/[id]/attachments/[attachmentId]`.
- Carregamento sob demanda: nenhum componente de suporte é importado na Home `/`, `/catalog` ou `/login`.
