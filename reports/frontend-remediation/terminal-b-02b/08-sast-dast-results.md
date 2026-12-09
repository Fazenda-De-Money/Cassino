# 08 — Resultados SAST (`Semgrep`) e DAST (`OWASP ZAP` / Probes Localhost)

## 1. Análise Estática — Semgrep (`Semgrep CLI 1.188.0` via `uvx`)

Executada sem rede externa (`--metrics=off`) contra `apps/player/src`, `apps/backoffice/src` e `apps/player/next.config.ts` (`510` targets / `481` arquivos TS rastreados):

1. **Execução com regras locais da branch (`Cassino-frontend-02/.semgrep/` — 7 regras TS):**
   - **Achados:** **`2` (`Blocking`)**, ambos no mesmo ponto pré-existente da `origin/main` (PR `#56`, não tocado pelo Terminal B):
     - `apps/player/src/lib/aviador/use-aviador-game.ts:312` (`semgrep.core-zero-forbid-non-constant-signature-compare` — uso de `===` ao comparar hashes client-side no verificador visual).
   - **Achados em arquivos modificados ou criados pelo Terminal B:** **`0`**.
2. **Execução cruzada somente leitura com as regras endurecidas de `SECURITY-RC-01` (`Cassino-security-01/.semgrep/` — 10 regras TS):**
   - **Achados:** **`30` (`Blocking`)**, **100% restritos aos arquivos exclusivos do Terminal A** ainda não mesclados na branch B:
     - `apps/player/src/app/admin/page.tsx:222,254,288` (`forbid-player-admin-risk-route`)
     - `apps/player/src/app/api/admin/risk/route.ts:40` (`forbid-player-admin-risk-route`)
     - `apps/player/src/lib/server/admin-risk-store.ts:358` (`forbid-player-admin-risk-route`)
     - `apps/player/src/app/api/play/arcade/route.ts:39` (`forbid-crash-point-leak`)
     - `apps/player/src/components/portfolio-10d1/demos/CrashVisualDemo.tsx:47..277` (`forbid-crash-point-leak`)
     - `apps/player/src/lib/server/arcade-round-engine.ts:82..331` (`forbid-crash-point-leak`)
     - `apps/player/src/lib/aviador/use-aviador-game.ts:312` (`forbid-non-constant-signature-compare`)
   - Isso comprova objetivamente que a remoção de `/admin` e a quarentena do `Crash` dependem do merge com `SECURITY-RC-01` no Terminal C.

## 2. Análise Dinâmica — OWASP ZAP & Probes Localhost

- **`ZAP_STATUS = BLOCKED_TOOL_UNAVAILABLE`:** nem `docker` nem `zaproxy` existem instalados no host Linux atual (`command -v docker` / `find /opt /usr/local ~/.local -iname "*zap*"` vazios). Seguindo as regras de auditoria, não foram baixados binários não auditados de terceiros. Executar `zap-baseline.py` em staging privado após `INTEGRATION-01`.
- **Probes HTTP / Browser locais autorizados (`127.0.0.1:3522` e `3523`) — executados:**
  - `GET /rota-inexistente-f02` no Backoffice -> HTTP **`404`**;
  - `GET /api/admin/risk` no Player (branch B isolada) -> HTTP **`200`** com `defaultLocalPinHint` (`PENDING_SECURITY_INTEGRATION`);
  - `Open-redirect ?from=https://evil.example/` em 15 jogos -> normalizado para `/catalog`;
  - Headers HTTP Player: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy` presente; `0` secrets em respostas JSON `/api/*`.
