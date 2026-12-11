# 05 — Regressão de segurança (HEAD integrado)

Stack descartável em loopback, com dados sintéticos: Player :3822, Backoffice :3823, FC :18640, GE :18641, PG :15640, Redis :16640.

## Bateria HTTP (`evidence/smoke-http.json`): 52/52 PASS
| Grupo | Casos | Resultado |
|---|---|---|
| AUTH: cadastro, senha, blocklist, Unicode, Origin externo, cookies host-only/HttpOnly, troca de senha | 7 | PASS |
| SESS: `/me`, identidades distintas, token inválido, logout sem/com CSRF, 403 não apaga cookie, replay após logout (me/rodada/carteira) | 10 | PASS |
| WAL: leitura própria, BOLA A→B (carteira e perfil), sem sessão, sem detalhes internos | 5 | PASS |
| CSRF: `/api/play/round` e `/api/play/arcade` (sem token, divergente, Origin externo, `Sec-Fetch-Site` cross-site, sem sessão) | 12 | PASS |
| BLK: crash isolado (410), PG Soft em quarentena (410) | 2 | PASS |
| ADM: Player `/admin`, `/api/admin/risk`, `/api/admin/risk/config` → 404 | 3 | PASS |
| BO: senha errada, MFA obrigatório, código errado, TOTP válido, **replay TOTP → 401**, cookie de Player no admin → 401, token admin no Player → 401, jogador no admin → 403 | 10 | PASS |
| RES: health sem topologia, `/api/verify` com Origin externo e payload inválido | 3 | PASS |

- **BO-06:** a API admin de usuários devolve e-mail **mascarado** (`maskEmailServer` de A). O rótulo herdado da INT-01 ("mascaramento só na UI") ficou desatualizado; o comportamento verificado é o correto.
- **Lockout:** três baterias seguidas na mesma janela de 30 s acionaram o bloqueio anti força bruta (429 por 15 min), comportamento esperado. A bateria registrada foi executada depois da janela, sem exceção introduzida.

## Outras verificações
| Verificação | Resultado |
|---|---|
| Prévias técnicas no build distribuível: `/design-lab`, `/mobile-shell-preview`, `/auth-preview`, `/storybook`, `/diagnostics` (Player) e `/auth-preview` (BO) | 404 |
| `Cache-Control: no-store` em `/api/*`; sem `X-Powered-By` | OK |
| E2E: sessão expirada, troca de identidade, BOLA pela UI, admin só após TOTP, jogador recusado no BO | 28/28 (relatório 11) |
| F03-OPS-01 ao vivo (produção sem seed) | 6/6 |
| Maker-checker real (auto-aprovação 403, 2º operador com MFA) | PASS |
| Cadeia de auditoria (`audit/verify`) | `valid:true` |
| Isolamento de preferências entre contas | corrigido e provado (relatório 10) |
| Testes de unidade/integração de A preservados (PII, revealEmail + MFA + log, teto maker-checker) | BO Vitest 74 PASS + 3 live FC executados à parte (3/3) |

## PostgreSQL (`:15640`, descartável)
| Item | Baseline de A | Integrado |
|---|---|---|
| Tabelas (`public` + `presentation`) | 13 | 13 |
| ENABLE + FORCE RLS | 12 | 12 (`schema_migrations` fora, como em A) |
| Policies | 67 | 67 |
| Roles `cz_fc_*` | 8 | 8 |
| Roles com SUPERUSER/BYPASSRLS/CREATEROLE/CREATEDB | 0 | 0 |
| Rotação com as 7 senhas (inclui `cz_fc_monitor`) | 7 | 7 |

## Backup / restore
| Verificação | Resultado |
|---|---|
| `pg_dump` como `cz_fc_runtime` / `cz_fc_readonly` | negado (exit 1) |
| `pg_dump --enable-row-security -Fc` como `cz_fc_backup` (sem BYPASSRLS) | sucesso (109 503 bytes) |
| Restauração em `corezero_restore` | sucesso |
| `diff` origem × restaurado: contagens das 13 tabelas, constraints (58), índices (39), sequences (3), funções (4), triggers (6), 67 policies com predicados, RLS/FORCE, 172 grants, 7 identidades e digests de 10 tabelas | **vazio: correspondência exata** |
| Observação | o arquivo do dump herda o umask do operador (saiu 0664 no shell desta sessão; corrigido para 0600). O runbook deve fixar `umask 077` |

## Supply chain (mesmas ferramentas e versões de A)
| Ferramenta | Resultado |
|---|---|
| Gitleaks 8.30.1: commits novos `f5c91e94..HEAD` | **0** |
| Gitleaks: árvore rastreada | 23, os mesmos fixtures/testes classificados por A (nenhum arquivo novo) |
| Gitleaks: histórico completo | 125 (histórico preservado; **não** se declara ZERO_LEAKS global) |
| OSV Scanner 2.7.1 (4 manifests) | 0 |
| Syft 1.57.2: SBOM regenerado (`sbom-syft.cdx.json`) | 799 componentes, sem caminhos locais |
| Grype 0.122.1 (`--only-fixed`) | 0 |
| Trivy 0.77.0 config / fs (HIGH, CRITICAL) | 0 / 0 |
| Semgrep (regras locais `.semgrep`) | 9: os mesmos falsos positivos de A (aviador, consumer-lab, labs, tools) |
| govulncheck (raiz e FC) | 0 / 0 |
| gosec raiz / FC | 0 / 7 (os mesmos FPs G101/G204 de A) |
| `npm audit` (Player) / `pnpm audit` (BO), nível high | 0 / 0 |
| Lockfiles | idênticos aos de A (`pnpm-lock` `507307b9…`); só scripts mudaram no `package.json` do BO |
| Não executados (indisponíveis) | CodeQL, OWASP ZAP, `pg_prove`, Squawk |

- **SUPPLY_CHAIN_STATUS:** CLEAN_CURRENT_TREE, com HISTORICAL_SECRETS_CONTAINED.
