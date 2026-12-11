# 10 — Stack local

Fora do repositório: `/home/curto-circuito/Documentos/DEV/.cassino-integration-01-stack/` (0700). Os segredos ficam em `secrets.env` (0600), gerados com `openssl rand -hex 32` e nunca impressos.

| Serviço | Endereço |
|---|---|
| Player (Next 16.5, `NODE_ENV=production`) | 127.0.0.1:3622 |
| Backoffice / PAM (MFA admin obrigatório) | 127.0.0.1:3623 |
| Página de revisão (temporária) | 127.0.0.1:3624 |
| Financial Core | 127.0.0.1:18540 |
| Game Engine | 127.0.0.1:18541 |
| sim-report | 127.0.0.1:18542 |
| PostgreSQL 17.12 | 127.0.0.1:15540 |
| Redis 8.12 (sem senha; binário do FC não suporta; loopback + protected-mode) | 127.0.0.1:16540 |

- Comandos: `stack.sh init | start | stop | restart-player | review | totp [email]`.
- Flags: `REAL_MONEY_ENABLED=false` e `SYNTHETIC_DATA_ONLY=true`.
- Nenhuma porta é externa; CAIS e DNS não foram alterados.
