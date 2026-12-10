# 10 — Auditoria do Backoffice (`:3723`)

Login administrativo + MFA TOTP (`CORE_ZERO_LAB_TOTP_V1`) e navegação por todos os **15 módulos** verificados com HTTP `200` e zero `pageErrors`.

| Módulo | Rota | Classificação | Observação / Fonte |
|---|---|---|---|
| Dashboard | `/backoffice` | **PARTIALLY_FUNCTIONAL** | Probes HTTP reais + KPIs locais do SQLite PAM |
| Usuários & KYC | `/backoffice/users` | **PARTIALLY_FUNCTIONAL** | Máscara visual na UI; API /api/v1/admin/users retorna payload completo (INT-MED-01 TA) |
| Permissões & Maker-Checker | `/backoffice/permissions` | **FULLY_FUNCTIONAL** | Operação validada pós-MFA |
| Sessões Ativas | `/backoffice/sessions` | **FULLY_FUNCTIONAL** | Operação validada pós-MFA |
| Alertas de Segurança | `/backoffice/security-alerts` | **FULLY_FUNCTIONAL** | Operação validada pós-MFA |
| Trilhas de Auditoria | `/backoffice/audit` | **FULLY_FUNCTIONAL** | Operação validada pós-MFA |
| Catálogo & Governança | `/backoffice/catalog` | **FULLY_FUNCTIONAL** | Somente leitura reconciliado com 22 títulos + PGSoft + bloqueio R$10 |
| CMS (8 módulos) | `/backoffice/content` | **FIXTURE_ONLY** | Preview local isolado em memória; backend especificado em 11-cms |
| Relatórios & Analytics | `/backoffice/reports` | **PARTIALLY_FUNCTIONAL** | Sondas reais PAM + preview analítico sintético (especificado em 12-analytics) |
| Reconciliação | `/backoffice/reconciliation` | **PARTIALLY_FUNCTIONAL** | Operação validada pós-MFA |
| Rewards Experimental | `/backoffice/rewards` | **PARTIALLY_FUNCTIONAL** | Campanhas financeiras/bônus depósito bloqueados |
| Histórico de Rodadas | `/backoffice/rounds` | **PARTIALLY_FUNCTIONAL** | Operação validada pós-MFA |
| Transações | `/backoffice/transactions` | **PARTIALLY_FUNCTIONAL** | Operação validada pós-MFA |
| Carteiras Virtuais | `/backoffice/wallets` | **PARTIALLY_FUNCTIONAL** | Operação validada pós-MFA |
| Configurações Lab | `/backoffice/settings` | **FULLY_FUNCTIONAL** | Operação validada pós-MFA |
