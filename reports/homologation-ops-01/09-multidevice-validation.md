# 09 — Validação Multidispositivo (`2` Navegadores × `2` Identidades × `2` Sessões)

Executado via `e2e-controls-multidevice.mjs` (`multidevice-validation.json`) com `3` `BrowserContext` isolados (`ctxA1`, `ctxA2` autenticados como `player.alpha`; `ctxB1` autenticado como `player.beta`).

## Matriz de Cenários (`7/7` Aprovados)

| Cenário | Escopo | Resultado Comprovado |
|---|---|---|
| **Avatar persistente** | Conta (`pam_avatars`) | Upload PNG em `ctxA1` -> `ctxA2` recebeu mesma versão e comparação byte-a-byte idêntica (`Buffer.compare === 0`) |
| **Preferências persistentes** | Conta (`player_preferences`) | Alteração em `ctxA1` (`theme=light`, `locale=en-US`, `soundEnabled=false`) sincronizou em `ctxA2`; `ctxB1` manteve `pt-BR`/`dark` |
| **Consentimento Analytics** | Conta (`user_privacy_settings`) | `analyticsOptIn=true` em `ctxA1` -> `ctxA2` refletiu `1`; `ctxB1` permaneceu `0` (restaurado a `false` após teste) |
| **Notificações** | Conta (`player_notifications`) | `read-all` em `ctxA1` zerou `unreadCount=0` em `ctxA2` |
| **Estado local do dispositivo** | Dispositivo (`localStorage`) | Gravação de marcador local em `ctxA1` retornou `null` em `ctxA2` (isolamento preservado) |
| **Refresh & Revogação** | Sessões | `POST /api/auth/refresh` `200` em `ctxA2`; `POST /api/pam/sessions/revoke-all` em `ctxA1` invalidou `ctxA2` (`401`) |
| **Logout & Troca de Conta** | Identidade | Logout em `ctxB1` (`401`) seguido de login `player.alpha` retornou perfil exclusivo de `player.alpha` sem vazamento residual |
