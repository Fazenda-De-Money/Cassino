# 04 — Inventário Completo do Backoffice & Catálogo Administrativo

Autenticação real realizada em `http://127.0.0.1:3523/login` com `admin.one@lab.igaming.test` + MFA TOTP (`IGC_LAB_TOTP_SEED=CORE_ZERO_LAB_TOTP_V1`). Todas as **15 rotas** sob `/backoffice/*` abriram com HTTP `200` e `0` `pageErrors`.

## 1. Classificação dos 15 Módulos + Funcionalidades Solicitadas (§10–§12)

| Módulo / Superfície | Rota | APIs Disparadas | Origem dos Dados | Classificação |
|---|---|---|---|---|
| Dashboard Operacional | `/backoffice` | `GET /api/v1/admin/dashboard` | SQLite PAM + sondas loopback | `FULLY_FUNCTIONAL` (métricas PAM; analítica de tráfego fica em `/reports` preview) |
| Usuários & Contas | `/backoffice/users` | `GET/PATCH /api/v1/admin/users` | SQLite PAM real + `maskEmail()` na UI | `FULLY_FUNCTIONAL` |
| Administradores & Permissões | `/backoffice/permissions` | `GET /api/v1/admin/approvals`, `/permissions` | SQLite PAM (Maker-Checker & RBAC) | `FULLY_FUNCTIONAL` |
| Alertas / Incidentes de Segurança | `/backoffice/security-alerts` | `GET/PATCH /api/v1/admin/security-alerts` | SQLite PAM real | `FULLY_FUNCTIONAL` |
| Sessões Ativas | `/backoffice/sessions` | `GET/DELETE /api/v1/admin/sessions` | SQLite PAM real | `FULLY_FUNCTIONAL` |
| Auditoria & Trilhas | `/backoffice/audit` | `GET /api/v1/admin/audit` | SQLite PAM hash-chain real | `FULLY_FUNCTIONAL` |
| Configurações Técnicas | `/backoffice/settings` | `GET/PATCH /api/v1/admin/settings` | SQLite PAM real (Maker-Checker) | `FULLY_FUNCTIONAL` |
| Carteiras Virtuais PAM | `/backoffice/wallets` | `GET /api/v1/admin/wallets` | `virtual_wallets` (`VCR` PAM) | `PARTIALLY_FUNCTIONAL` (isolada do `FINANCIAL_CORE_PG` `FCRED`) |
| Transações (Ledger) | `/backoffice/transactions` | `GET /api/v1/admin/transactions` | SQLite PAM / FC quando online | `PARTIALLY_FUNCTIONAL` |
| Histórico de Rodadas | `/backoffice/rounds` | `GET /api/v1/admin/rounds` | SQLite PAM / GE | `PARTIALLY_FUNCTIONAL` |
| Reconciliação | `/backoffice/reconciliation` | `GET/POST /api/v1/admin/reconciliation` | SQLite PAM / FC | `PARTIALLY_FUNCTIONAL` |
| Rewards / Recompensas | `/backoffice/rewards` | `GET /api/v1/admin/rewards` | SQLite PAM (pontos não conversíveis) | `PARTIALLY_FUNCTIONAL` |
| **Catálogo Administrativo** | `/backoffice/catalog` | Somente `GET /api/v1/auth/me` | Matriz estática classificada + governança | `PARTIALLY_FUNCTIONAL` (`READ_ONLY`; bloqueia alterações de RTP/margem e exibe `SECURITY_BLOCKED` + `LEGAL_BLOCKED`) |
| **Gestão de Conteúdo / Banners / Categorias / Visual** | `/backoffice/content` | Somente `GET /api/v1/auth/me` | `content-fixtures.ts` (`PREVIEW_LOCAL_FIXTURE`) | `FIXTURE_ONLY` (sem persistência backend, criar/arquivar/histórico remotos ausentes = `BACKEND_MISSING`) |
| **Relatórios & Indicadores de Acesso** | `/backoffice/reports` | `GET /api/v1/auth/me`, `/admin/dashboard` | Probes PAM reais + `analytics-fixtures.ts` (`SYNTHETIC_PREVIEW`) | `PARTIALLY_FUNCTIONAL` (KPIs PAM reais; acessos agregados/páginas/demos são `FIXTURE_ONLY` sem coletor backend = `BACKEND_MISSING`) |
| **Indicações / Bônus R$ 10** | `/backoffice/catalog` (card) | Nenhuma | Declaração jurídica apenas | `LEGAL_BLOCKED` (`BLOCKED_LEGAL_REVIEW`) |

## 2. Catálogo Administrativo Completo (§13)

| GAME_ID | GAME_NAME | ROUTE | ENGINE | VERSION | LICENSE_STATUS | SECURITY_STATUS | AVAILABILITY_STATUS | TEST_STATUS |
|---|---|---|---|---|---|---|---|---|
| `touro-obsidiana` | Touro Obsidiana | `/demos/obsidian-bull` | Pixi / EventBook v1 | `CATALOG_V1` | `PROPRIETARY_APPROVED` | `REQUIRES_CSRF_PATCH` (Grupo 02) | `AVAILABLE_DEMO` | `PLAYWRIGHT_PASS` |
| `tigre-imperial` | Tigre Imperial | `/demos/imperial-tiger` | Pixi / EventBook v1 | `CATALOG_V1` | `PROPRIETARY_APPROVED` | `REQUIRES_CSRF_PATCH` (Grupo 01) | `AVAILABLE_DEMO` | `PLAYWRIGHT_PASS` |
| `lebre-de-jade` | Lebre de Jade | `/demos/jade-hare` | Pixi / SVG 3-4-3 | `14D.4` | `PROPRIETARY_APPROVED` | `CONSOLIDATED` | `AVAILABLE_DEMO` | `PLAYWRIGHT_PASS` |
| `guardiao-lynx` | Guardião Lynx | `/demos/guardian-lynx` | Pixi / SVG 3-4-3 | `14D` | `PROPRIETARY_APPROVED` | `CONSOLIDATED` | `AVAILABLE_DEMO` | `PLAYWRIGHT_PASS` |
| `coelho-lunar` | Coelho Lunar 3-4-3 | `/demos/lunar-rabbit` | Pixi / EventBook v1 | `CATALOG_V1` | `PROPRIETARY_APPROVED` | `REQUIRES_CSRF_PATCH` (Grupo 02) | `AVAILABLE_DEMO` | `PLAYWRIGHT_PASS` |
| `aviador-esmeralda` | Aviador Esmeralda | `/jogos/aviador-esmeralda` | Crash BFF + Game Engine | `1.0` | `PROPRIETARY_APPROVED` | `CSRF_READY` (`playerFetch`) | `AVAILABLE_DEMO` | `PLAYWRIGHT_PASS` (UI/retorno; BFF 503 sem GE `:8081`) |
| `coinflip` | Cara ou Coroa | `/simulation/coinflip` | PCG64 Offline / `EmeraldStage` | `CATALOG_V1` | `PROPRIETARY_APPROVED` | `REQUIRES_CSRF_PATCH` (Grupo 03) | `AVAILABLE_DEMO` | `PLAYWRIGHT_PASS` |
| `dice` | Dado D6 | `/simulation/dice` | PCG64 Offline / `EmeraldStage` | `CATALOG_V1` | `PROPRIETARY_APPROVED` | `REQUIRES_CSRF_PATCH` (Grupo 03) | `AVAILABLE_DEMO` | `PLAYWRIGHT_PASS` |
| `roulette_eu` | Roleta Europeia | `/simulation/roulette_eu` | PCG64 Offline / `EmeraldStage` | `CATALOG_V1` | `PROPRIETARY_APPROVED` | `REQUIRES_CSRF_PATCH` (Grupo 03) | `AVAILABLE_DEMO` | `PLAYWRIGHT_PASS` |
| `slots_3x1` | Cilindros 3×1 | `/simulation/slots_3x1` | PCG64 Offline / `EmeraldStage` | `CATALOG_V1` | `PROPRIETARY_APPROVED` | `REQUIRES_CSRF_PATCH` (Grupo 03) | `AVAILABLE_DEMO` | `PLAYWRIGHT_PASS` |
| `plinko` | Pirâmide Plinko | `/simulation/plinko` | PCG64 Offline / `EmeraldStage` | `CATALOG_V1` | `PROPRIETARY_APPROVED` | `REQUIRES_CSRF_PATCH` (Grupo 03) | `AVAILABLE_DEMO` | `PLAYWRIGHT_PASS` |
| `limbo` | Multiplicador Alvo | `/simulation/limbo` | PCG64 Offline / `EmeraldStage` | `CATALOG_V1` | `PROPRIETARY_APPROVED` | `REQUIRES_CSRF_PATCH` (Grupo 03) | `AVAILABLE_DEMO` | `PLAYWRIGHT_PASS` |
| `mines` | Mines Esmeralda | `/demos/mines` | Portfolio Visual / BFF | `10D.1` | `PROPRIETARY_APPROVED` | `CONSOLIDATED` (hardening TA pós-merge) | `AVAILABLE_DEMO` | `PLAYWRIGHT_PASS` |
| `wheel` | Roda Esmeralda | `/demos/wheel` | Portfolio Visual / BFF | `10D.1` | `PROPRIETARY_APPROVED` | `CONSOLIDATED` | `AVAILABLE_DEMO` | `PLAYWRIGHT_PASS` |
| `jackpot` | Anel Jackpot | `/demos/jackpot` | Portfolio Visual / BFF | `10D.1` | `PROPRIETARY_APPROVED` | `CONSOLIDATED` | `AVAILABLE_DEMO` | `PLAYWRIGHT_PASS` |
| `crash-demo` | Trajetória Crash | `/demos/crash` | `CrashVisualDemo` | `10D.1` | `PROPRIETARY_APPROVED` | `QUARANTINED_IN_TA` (`410 ARCADE_CRASH_ISOLATED`) | `AVAILABLE_DEMO` (em B) / `SECURITY_BLOCKED` (em `INTEGRATION-01`) | `NOT_RETESTED_LIVE` |
| `arcade-h5` | Arcade H5 (6 slugs) | `/jogos/arcade/*` | Static HTML + Stake RGS | `PR #62` | `LOCAL_UNVERIFIED` | `USE_GAME_RETURN_44PX` | `INCOMPLETE` (bundles `.gitignore` ausentes em `public/arcade`) | `CODE_ONLY` |
| `pgsoft-h5` | Bundles PGSoft H5 | `/jogos/pg` | Runtime Quarentenado | `PR #60` | `LICENSE_BLOCKED` | `SECURITY_BLOCKED` (`410` em TA; histórico c/ `server.key`) | `SECURITY_BLOCKED` | `QUARANTINED_NEVER_EXECUTED` |
