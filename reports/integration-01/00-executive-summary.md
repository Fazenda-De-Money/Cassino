# INTEGRATION-RC-01 — Sumário executivo

**Veredito:** `INTEGRATION-RC-01 READY_FOR_INDEPENDENT_LOCAL_REVIEW` (homologação local apenas; **não** é aprovação de produção).

| Item | Valor |
|---|---|
| Branch | `integration/mission-01-security-frontend` |
| HEAD | `ca5ecf7ccec0344d6e7db8aa46f4b4448af71f86` |
| Worktree | `/home/curto-circuito/Documentos/DEV/Cassino-integration-01` |
| Base comum | `c6b7db0b` |
| SECURITY-RC-01 (A) | `b66d913a` (código `00865dcc`) |
| FRONTEND-RC-01 (B) | `e1347134` (código `c7be81c6`) |
| Excluído | `origin/main` `82436a1b` (PR #64) |
| Push / merge na main / deploy | nenhum |

## O que foi feito
1. Verificação de baselines, ancestralidade e checksums (A 35/35 OK; B 18/18 no archive + 38/38 no worktree; 20 artefatos não rastreados de B ausentes no archive — esperado).
2. Merge `--no-ff` de B sobre A (`7ca9dc88`): 0 conflitos textuais; único arquivo tocado por ambos (`next.config.ts`) mesclado corretamente.
3. 9 commits próprios (todos ≤ 500 linhas): patches obrigatórios CSRF 1–4 e senha, isolamento de sessão/carteira por identidade e 7 correções achadas nos testes reais.
4. Stack local descartável em loopback (PG 17.12, Redis 8.12, FC, GE, sim-report, Backoffice/PAM, Player) com credenciais geradas e rotacionadas.

## Resultado dos gates
| Gate | Resultado |
|---|---|
| Estático (typecheck/lint/unit/build — Player, Backoffice, FC, GE) | verde; 0 erros |
| Smoke HTTP de segurança (CSRF, Origin, BOLA, MFA, replay TOTP, revogação) | 52/52 |
| E2E full-stack com UI real (5 vídeos) | 28/28 |
| Testes live do Financial Core (antes sempre skipped) | 3/3 |
| 10 viewports × 6 páginas + axe WCAG 2.1 AA | 60/60 sem overflow e sem serious/critical |
| Jogos | 15 OK · 1 em quarentena visível · 6 bloqueados (bundle/licença) |
| RLS / roles / backup-restore | FORCE RLS 12/13; 0 BYPASSRLS; restore com md5 idêntico |
| Scanners | govulncheck 0 · npm/pnpm audit 0 · trivy 0 · grype 0 · gitleaks só fixtures/testes |

## Achados novos desta integração
| ID | Sev. | Status | Resumo |
|---|---|---|---|
| INT-HIGH-01 | HIGH | FIXED_VERIFIED | cz_fc_monitor (LOGIN + pg_monitor) mantinha senha estática da migration 000008: rotate-passwords não cobria a  |
| INT-MED-01 | MEDIUM | OPEN | GET /api/v1/admin/users devolve e-mail completo; mascaramento só na UI (maskEmail) |
| INT-MED-02 | MEDIUM | FIXED_IN_TREE_HISTORY_RETAINED | docs/integration/pgsoft-h5.md trazia DB_PASSWORD e API_SECRET do ambiente DEV do serviço PG Soft removido |
| INT-MED-03 | MEDIUM | FIXED_VERIFIED | /design-lab (prévias com fixtures) respondia 200 sem autenticação no build de produção (herdado da base #63) |
| INT-MED-04 | MEDIUM | FIXED_VERIFIED | financial-core-live.test.ts com fixture defasado (escopo inexistente ledger:admin; jogadores sem prefixo playe |
| INT-MED-05 | MEDIUM | BLOCKED_LICENSE_AND_BUNDLE | 6 títulos /jogos/arcade/* abrem iframe /arcade/<slug>/index.html inexistente (404): bundle é gerado no Docker  |
| INT-MED-06 | MEDIUM | FIXED_VERIFIED | Cache ["wallet"] sem identidade podia exibir saldo de outra conta após troca de sessão |
| INT-PERF-01 | MEDIUM | OPEN | /catalog LCP mediano 4,9 s (perfil mobile 4x CPU, 1,6 Mbps): CatalogA usa useSearchParams e a grade sai do HTM |
| INT-LOW-01 | LOW | FIXED_VERIFIED | Logout recusado por CSRF/Origin (403) apagava cookies mantendo sessão viva no PAM (logout forçado cross-site) |
| INT-LOW-02 | LOW | OPEN | Header X-Powered-By: Next.js presente em Player e Backoffice |
| INT-LOW-03 | LOW | OPEN_PRE_EXISTING | CSP com script-src 'unsafe-inline' (baseCsp preservada conforme missão) |
| INT-LOW-04 | LOW | OPEN | Trajetória Crash segue visível no catálogo (sem jogar, isolada) com "Banca" local e referência ao modo Aviador |
| INT-LOW-05 | LOW | OPEN | BFF admin (client.ts:166) pede escopo inexistente ledger:admin (ignorado pelo FC; sem impacto funcional) |
| INT-LOW-06 | LOW | OPEN | pnpm-lock.yaml do Backoffice ignorado pelo Git (.gitignore:61): instalação não hermética; trivy/grype não veem |
| INT-A11Y-01 | SERIOUS | FIXED_VERIFIED | axe label-content-name-mismatch no saldo e no avatar (páginas autenticadas) |
| INT-DOC-01 | INFO | DOCUMENTED | Matriz de conflitos de A (linha 16) dizia que B não alterou apps/backoffice; B alterou 21 arquivos de UI/marca |
| INT-NT-01 | INFO | NOT_TESTED_TOOL_UNAVAILABLE | semgrep, osv-scanner, CodeQL, OWASP ZAP e syft indisponíveis; não instalados (regra da missão) |

## Bloqueios e limites honestos
- Performance mobile: `/catalog` LCP mediano 4884 ms (> 4 s) no perfil 4x CPU / 1,6 Mbps → INT-PERF-01 (Terminal B).
- 6 títulos arcade sem bundle (licença de terceiros não validada) → INT-MED-05.
- semgrep, OSV, CodeQL, ZAP e syft indisponíveis (não instalados por regra) → INT-NT-01.
- `ZERO_LEAKS` **não** é declarado: o histórico Git mantém 4 hits `private-key` (AUDIT-A-CRIT-004, contido) e valores do doc PG Soft (INT-MED-02).
