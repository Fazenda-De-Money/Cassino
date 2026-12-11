# 05 — Módulo Administrativo de Suporte no Backoffice (`PLAYER-SERVICES-01`)

## 1. Fila, Contadores SQL e Privacidade
- Rota administrativa: `apps/backoffice/src/app/backoffice/support/page.tsx`, registrada em `BACKOFFICE_NAV` (`AppShell.tsx`) sob `/backoffice/support`.
- **Contadores reais (`listAdminTickets` em `support-admin-service.ts`):** `SELECT status, COUNT(*) as c FROM support_tickets GROUP BY status` popula `counters.OPEN`, `counters.IN_PROGRESS`, `counters.WAITING_USER`, `counters.RESOLVED`, `counters.CLOSED` e `counters.total`. Nenhum número hardcoded.
- **Minimização de PII:** `maskEmail` mascara o e-mail do solicitante (`user_email_masked`) tanto na fila quanto no detalhe do chamado; a resposta pública e a fila não expõem e-mail completo nem segredos.

## 2. Triagem, Atribuição, Respostas e Notas Internas
- `AdminTicketDetailPanel.tsx` oferece:
  - Alteração auditada de `status`, `priority`, `assignedTo` (lista de operadores ativos em `SUPPORT|COMPLIANCE|ADMIN|SUPER_ADMIN`) e justificativa via `PATCH /api/v1/admin/support/tickets/[id]`.
  - Compositor de **resposta pública** (`isInternal: false`), que atualiza status para `WAITING_USER` (quando aplicável) e gera notificação `SUPPORT_REPLY` ao Player.
  - Compositor visualmente isolado de **nota interna da equipe** (`isInternal: true`, aviso explícito *"Visível apenas no Backoffice — nunca enviada ao Player"*).
  - Lista de anexos com badge `UNSCANNED_NO_LOCAL_AV` e download via `/api/v1/admin/support/tickets/[id]/attachments/[attachmentId]`.
  - Trilha completa `support_status_history` e `support_assignments`.
