# 13 — Especificação do Futuro Módulo de Tickets e Suporte (`/account/support`)

## Situação Atual
A interface Player oferece FAQ pesquisável e atalhos reais de autoatendimento, exibindo aviso claro de que chamados e chat humano estão indisponíveis nesta homologação.

## 1. Entidades & Estados
- `support_tickets (id, protocol_code, user_id, category [ACCESS|SECURITY|PRIVACY|DEMO_BUG|OTHER], subject, status [OPEN|TRIAGED|WAITING_USER|RESOLVED|CLOSED], priority [LOW|MEDIUM|HIGH], assigned_operator_id, created_at, updated_at, resolved_at)`
- `support_messages (id, ticket_id, sender_type [PLAYER|OPERATOR|SYSTEM], sender_id, body_plain, attachment_id, created_at)`
- `support_attachments (id, message_id, sha256, mime_type, byte_size, scan_status)`

## 2. Fluxo, SLA & Permissões
- Player cria/visualiza apenas seus próprios tickets (`pam:self:read`/`pam:self:write` + BOLA check `ticket.user_id === actor.id`, rate limit 5 tickets/hora).
- Operadores `SUPPORT`/`COMPLIANCE`/`ADMIN` respondem no novo módulo `/backoffice/support` (`admin:support:read`, `admin:support:reply`), com **mascaramento de e-mail/IP** na listagem e auditoria completa de acesso/alteração de status.
- SLA inicial: resposta triagem <= 4h úteis (segurança/acesso <= 1h). Upload de anexo opcional somente PDF/PNG/JPEG até 2 MB re-encodado.

## 3. Testes Obrigatórios
- BOLA/IDOR (jogador A não lê/responde ticket de jogador B), XSS em mensagens, rate limit, RBAC operador e trilha de auditoria.
