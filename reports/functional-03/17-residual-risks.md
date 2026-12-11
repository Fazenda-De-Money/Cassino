# 17 — Riscos Residuais e Lacunas Documentadas

1. **`F03-OPS-01` (HIGH — Escopo Terminal A / PAM):** em `NODE_ENV=production` sem `IGC_ALLOW_SYNTHETIC_SEED=true`, `seedDatabase()` bloqueia a execução e deixa `role_permissions` vazia, fazendo `PATCH /api/pam/profile` e `/api/wallet` devolverem `403 FORBIDDEN_PERMISSION` para contas recém-cadastradas. É indispensável separar o bootstrap determinístico de `DEFAULT_ROLE_PERMISSIONS` da carga de usuários sintéticos de laboratório antes de qualquer staging compartilhado.
2. **`INT-MED-01` (MEDIUM — Escopo Terminal A):** `GET /api/v1/admin/users` retorna e-mail completo no JSON administrativo; mascaramento permanece garantido na UI.
3. **`F03-MOD-01` (INFO):** `/backoffice/content` (CMS 8 módulos), `/backoffice/reports` (seção analítica agregada) e chamados de `/account/support` seguem sem backend persistido (especificados nos docs `11`, `12` e `13`).
4. **Pacotes Arcade Externos (6 títulos):** seguem bloqueados e sem distribuição até análise jurídica/licença dos repositórios de terceiros (`AnsonH/plinko-game`, `engineio/web-sdk`, `minterwelon-dev/Parol-Nights--Slots-Game`).
5. **Homologação Sem Dinheiro Real:** `FINANCIAL_CORE_BASE_URL` não esteve conectado nesta pilha funcional isolada (validado estado `Indisponível` limpo e layout longo via interceptação controlada); `REAL_MONEY_ENABLED = FALSE`.
