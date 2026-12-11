# 03 — Verificação SMTP Real de Homologação (`Mailpit v1.34.1`)

- **Classificação final:** **`REAL_LOCAL_SMTP_VERIFIED`**
- **Servidor:** `Mailpit v1.34.1` oficial em `127.0.0.1:18695` (SMTP) e `127.0.0.1:18696` (HTTP), banco efêmero local.
- **Envio externo:** Desabilitado (`externalSmtpApproved = false`).

## Separação de Evidências

1. **`MOCK_VERIFIED`:** Testes unitários/integração Vitest de geração de token e validação.
2. **`PROTOCOL_EMULATOR_VERIFIED`:** Emulador TCP loopback da `HOMOLOGATION-OPS-01`.
3. **`REAL_LOCAL_SMTP_VERIFIED`:** Fluxo completo executado nesta entrega contra o binário oficial `Mailpit v1.34.1`:
   - Solicitação `POST /api/auth/password-reset/request`: HTTP `200`
   - Mensagem recebida na caixa `Mailpit` via HTTP API: `true`
   - Link/token extraído sem logar token em relatório: `true`
   - Token expirado/inválido: HTTP `400`
   - Token válido + troca de senha: HTTP `200`
   - Reuso do mesmo token (uso único): HTTP `400`
   - Login com nova senha: HTTP `200`
   - Sessão anterior invalidada: HTTP `401`
