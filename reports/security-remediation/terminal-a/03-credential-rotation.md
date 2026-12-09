# 03 — Auditoria e Rotação de Credenciais (Onda 0C)

- **Commit:** `cd391db6`, complementado por `870b359a` (`pool.go` bloqueando senhas estáticas de migration) e `aab6b5fc` (`lab-totp-seed.ts`).
- **Achados:** `AUDIT-A-CRIT-004` (`CONTAINED`), `AUDIT-A-HIGH-011` (`FIXED_VERIFIED`), `AUDIT-A-HIGH-004` (`PARTIALLY_FIXED`), `AUDIT-A-FP-001` & `AUDIT-A-FP-002` (`FALSE_POSITIVE_CONFIRMED`).

## 1. Separação Explícita dos Resultados Gitleaks (`8.30.1`)

| Escopo de Varredura | Hits Brutos | Segredos Reais / Ação |
|---|---:|---|
| **Working Tree atual (`--no-git --source . --redact`)** | `76` | **`0` chaves privadas `server.key`** e **`0` segredos hardcoded `DEV_INTERNAL_BFF_SECRET`**. Os `76` hits concentram-se em fixtures JSON sintéticas/tests (`*_test.go`, `token_test.go`, `fixtures/*`), cache `.next` e assets estáticos do `services/pgsoft-h5` em quarentena. |
| **Build Backoffice (`--no-git --source apps/backoffice/.next/static`)** | `0` | **`0` leaks** |
| **Build Player (`--no-git --source apps/player/.next/static`)** | `3` | Falso-positivo conhecido (`AUDIT-A-FP-001`: tokens genéricos em chunks Pixi/EventBook, `0` chaves/JWTs reais). |
| **Histórico Git completo (`--source . --redact`, `2309` commits)** | `125` | Preserva intencionalmente os `4` hits históricos de `server.key` (`2aeca27f32`, `48ba2a7630`) — não reescrito por política (`AUDIT_REWRITE=FALSE`). |

## 2. Classificação Sanitizada e Plano de Rotação

| Tipo / Localização | Classificação | Ação Executada | Plano & Responsável pela Rotação |
|---|---|---|---|
| `services/pgsoft-h5/{,src/}server.key` & `.crt` | `CONFIRMED_COMPROMISED` / `ROTATION_REQUIRED` | `git rm` do working tree + bloqueio em `.gitignore` (`*.key`, `*.pem`, `server.key`, `server.crt`) | Infra/SecOps revogar par TLS em qualquer ambiente antigo; janela opcional de `git filter-repo` após aprovação do dono |
| `DEV_INTERNAL_BFF_SECRET` (`apps/player/src/lib/server/config.ts`, `apps/backoffice/src/lib/security/csrf.ts`) | `LOCAL_DEVELOPMENT` (remediado) | Removido literal fixo; `null` fail-closed fora de `NODE_ENV=test` e CSPRNG efêmero por processo em teste | SecOps provisionar `PAM_INTERNAL_BFF_SECRET` distinto por ambiente via CAIS secrets / KeyHybrid |
| `IGC_LAB_TOTP_SEED` (`apps/backoffice/src/lib/security/lab-totp-seed.ts`) | `SYNTHETIC_TEST_ONLY` | Obrigatório via env fora de teste; seed bloqueado em `NODE_ENV=production` sem opt-in explícito | PAM Owner gerar seed aleatório por administrador via onboarding TOTP |
| `cz-fc-*-local-scram` (`migrations/000004`, `000008`, `common.sh`, `pool.go`) | `LOCAL_DEVELOPMENT` | `common.sh` rotaciona via `openssl rand -hex 24`; `pool.go` rejeita padrão `cz-fc-*-local-scram` quando hardened | DB Owner aplicar `ALTER ROLE` em bancos persistentes fora de teste (`000004`/`000008` preservadas para checksum) |
| Chaves IA/GitHub/CAIS/Cloudflare | `UNKNOWN` / `NONE_IN_REPO` | Nenhuma chave de API externa encontrada no código ou `.next`; credenciais permanecem fora do repo via KeyHybrid (`kh`) | N/A |
