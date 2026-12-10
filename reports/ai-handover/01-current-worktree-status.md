# 01 — Estado das Worktrees e Serviços

## Worktrees Ativas (`git worktree list`)

| Worktree | Branch | HEAD | Papel / Política |
|---|---|---|---|
| `/home/curto-circuito/Documentos/DEV/Cassino` | `feat/t04-guardian-lynx-v2` | `309a0ecb` | Repo principal (não tocar) |
| `/home/curto-circuito/Documentos/DEV/Cassino-integration-02` | `integration/mission-02-consolidated` | `9c7342fd` | Baseline `INTEGRATION-RC-02` congelada |
| `/home/curto-circuito/Documentos/DEV/Cassino-security-03` | `security/mission-03-privacy-infrastructure` | `07a6d9d5` | Terminal A congelado |
| `/home/curto-circuito/Documentos/DEV/Cassino-player-services-01` | `feat/player-services-01` | `99eb87d8` | Terminal B congelado |
| `/home/curto-circuito/Documentos/DEV/Cassino-admin-platform-01` | `feat/admin-platform-01` | `d223d78e` | Terminal C congelado |
| `/home/curto-circuito/Documentos/DEV/Cassino-integration-03` | `integration/mission-03-complete-platform` | `4a43ac36` | **Alvo ativo da integração** |

## Estado Git da Worktree `Cassino-integration-03`

- **Alterações rastreadas / staged:** nenhuma (`git diff --stat` e `git diff --cached --stat` vazios).
- **Merge / Rebase / Cherry-pick em andamento:** nenhum.
- **Conflitos pendentes:** nenhum.
- **Arquivos não monitorados encontrados:** `reports/integration-03/` (9 scripts em `scripts/` e 7 JSONs em `evidence/`).

## Serviços Ativos da Stack Descartável (`.cassino-integration-03-stack`)

| Serviço | Endereço | Status observado | Observação |
|---|---|---|---|
| PostgreSQL 17.12 | `127.0.0.1:15670` | Ativo | 10 migrations aplicadas, 7 roles rotacionadas, 12 FORCE RLS, 57+10 policies (`public`+`presentation`) |
| Redis 8.12.0 | `127.0.0.1:16670` | Ativo (`pid=914379`) | `redis.pid` ainda aponta para PID antigo `911768` (atualizar após E2E 07) |
| Financial Core | `127.0.0.1:18670` | Ativo (`pid=863889`) | Role runtime endurecida `cz_fc_runtime` |
| Game Engine | `127.0.0.1:18671` | Ativo (`pid=863936`) | Conectado ao Financial Core `:18670` |
| Sim Report | `127.0.0.1:18672` | Ativo (`pid=863937`) | Somente localhost |
| Player Frontend | `127.0.0.1:4122` | Ativo (`pid=879015`) | Build `10:37:32` alinhado ao último commit do Player (`3284fc5a`) |
| Backoffice | `127.0.0.1:4123` | Ativo (`pid=890022`) | Build `10:48:07` alinhado ao HEAD `4a43ac36` |
| Review Hub | `127.0.0.1:4124` | Inativo | A iniciar após geração dos relatórios finais |

Portas de outros agentes (`3622-3624`, `3722-3724`, `3822-3824`, `3922-3924`, `4022-4024`, `5438`) preservadas; servidor `:3700` parado.
