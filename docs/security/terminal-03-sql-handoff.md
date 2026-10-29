# Handoff de Auditoria SQL (15 Ocorrências Semgrep) — Encaminhamento ao Terminal 3

**Origem do alerta:** Regra customizada `.semgrep/core-zero-rules.yml` (`semgrep.core-zero-forbid-sql-template-interpolation`, severidade `ERROR`) executada na auditoria independente anterior (`reports/semgrep-audit.json`).
**Política aplicada pelo Terminal 4:** Nenhum arquivo de `apps/backoffice/` foi modificado nem a regra Semgrep foi relaxada ou teve allowlist ampliada. O Terminal 4 classifica todas as 15 ocorrências com evidências e encaminha a refatoração ao **Terminal 3** (dono do PAM / Backoffice).

---

## 1. Inventário e Classificação Individual (15/15 Ocorrências)

Todas as 15 ocorrências utilizam interpolação `${...}` em template string SQL para compor cláusulas opcionais `WHERE` ou `ORDER BY`, enquanto **todos os valores fornecidos pelo usuário** são vinculados via placeholders posicionais `?` em `.get(...args)` / `.all(...args)`.

| # | Arquivo | Linhas | Construção Dinâmica | Parametrização de Valores | Origem dos Identificadores | Classificação | Correção Recomendada (T3) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `apps/backoffice/src/app/api/v1/admin/approvals/route.ts` | `12-21` | `${where}` (`""` ou `"WHERE a.status = ?"`) | `status` passado em `...args` via `?` | Literais estáticas internas (`route.ts:10`) | Padrão estrutural seguro, porém viola regra anti-template SQL | Substituir por 2 chamadas `db.prepare("...")` com strings literais estáticas (`if (status) ... else ...`). |
| 2 | `apps/backoffice/src/lib/services/admin-service.ts` | `102-103` | `${whereSql}` (`COUNT(*)` em `listUsersAdmin`) | `q`, `role`, `status` via `?` em `...args` | Cláusulas literais fixas concatenadas (`admin-service.ts:85-97`) | Composição dinâmica segura (sem identificador de usuário) | Adotar query builder SQLite estático parametrizado por combinações fixas ou helper dedicado sem template string livre. |
| 3 | `apps/backoffice/src/lib/services/admin-service.ts` | `107-119` | `${whereSql}`, `ORDER BY ${sortCol} ${sortDir}` | `q`, `role`, `status`, `pageSize`, `offset` via `?` | `sortCol` restrito à allowlist estática `USER_SORT_ALLOWLIST` (`admin-service.ts:8-14`); `sortDir` restrito a `'ASC'`/`'DESC'` | Allowlist estática segura de coluna/direção; viola regra anti-template SQL | Mapear combinações válidas `(sortCol, sortDir)` por tabela de queries estáticas sem interpolação. |
| 4 | `apps/backoffice/src/lib/services/admin-service.ts` | `191` | `${where}` (`COUNT(*)` em `listWalletsAdmin`) | `search` (`LIKE ?`) em `...args` | Literal fixa (`"WHERE LOWER(u.email) LIKE ? OR ..."` em `188`) | Composição binária simples | Dividir em duas queries literais estáticas (`search ? stmtFiltered : stmtAll`). |
| 5 | `apps/backoffice/src/lib/services/admin-service.ts` | `195-203` | `${where}` (`SELECT ...` em `listWalletsAdmin`) | `search`, `pageSize`, `offset` via `?` | Literal fixa (`188`) | Composição binária simples | Dividir em duas queries literais estáticas. |
| 6 | `apps/backoffice/src/lib/services/admin-service.ts` | `213` | `${where}` (`COUNT(*)` em `listTransactionsAdmin`) | `entryType` via `?` | Literal fixa (`"WHERE l.entry_type = ?"` em `211`) | Composição binária simples | Dividir em duas queries literais estáticas. |
| 7 | `apps/backoffice/src/lib/services/admin-service.ts` | `214-219` | `${where}` (`SELECT ...` em `listTransactionsAdmin`) | `entryType`, `pageSize`, `offset` via `?` | Literal fixa (`211`) | Composição binária simples | Dividir em duas queries literais estáticas. |
| 8 | `apps/backoffice/src/lib/services/admin-service.ts` | `229` | `${where}` (`COUNT(*)` em `listRoundsAdmin`) | `outcome` via `?` | Literal fixa (`"WHERE g.outcome = ?"` em `227`) | Composição binária simples | Dividir em duas queries literais estáticas. |
| 9 | `apps/backoffice/src/lib/services/admin-service.ts` | `230-235` | `${where}` (`SELECT ...` em `listRoundsAdmin`) | `outcome`, `pageSize`, `offset` via `?` | Literal fixa (`227`) | Composição binária simples | Dividir em duas queries literais estáticas. |
| 10 | `apps/backoffice/src/lib/services/admin-service.ts` | `246` | `${where}` (`COUNT(*)` em `listSessionsAdmin`) | `now` via `?` | Literal fixa (`"WHERE s.revoked_at IS NULL AND s.expires_at > ?"` em `244`) | Composição booleana binária | Dividir em duas queries literais estáticas (`onlyActive ? ... : ...`). |
| 11 | `apps/backoffice/src/lib/services/admin-service.ts` | `247-254` | `${where}` (`SELECT ...` em `listSessionsAdmin`) | `now`, `pageSize`, `offset` via `?` | Literal fixa (`244`) | Composição booleana binária | Dividir em duas queries literais estáticas. |
| 12 | `apps/backoffice/src/lib/services/admin-service.ts` | `301` | `${where}` (`COUNT(*)` em `listSecurityAlertsAdmin`) | `status` via `?` | Literal fixa (`"WHERE status = ?"` em `299`) | Composição binária simples | Dividir em duas queries literais estáticas. |
| 13 | `apps/backoffice/src/lib/services/admin-service.ts` | `302-303` | `${where}` (`SELECT ...` em `listSecurityAlertsAdmin`) | `status`, `pageSize`, `offset` via `?` | Literal fixa (`299`) | Composição binária simples | Dividir em duas queries literais estáticas. |
| 14 | `apps/backoffice/src/lib/services/admin-service.ts` | `373` | `${whereSql}` (`COUNT(*)` em `listAuditLogsAdmin`) | `outcome`, `action` via `?` | Cláusulas literais fixas (`365, 369`) | Composição com 2 filtros opcionais | Usar 4 queries estáticas pré-indexadas ou filtro `( ? = '' OR col = ? )` com string SQL literal única. |
| 15 | `apps/backoffice/src/lib/services/admin-service.ts` | `374-375` | `${whereSql}` (`SELECT ...` em `listAuditLogsAdmin`) | `outcome`, `action`, `pageSize`, `offset` via `?` | Cláusulas literais fixas (`365, 369`) | Composição com 2 filtros opcionais | Usar string literal estática com filtro condicional `(? IS NULL OR outcome = ?)` sem interpolação `${...}`. |

---

## 2. Síntese para Encaminhamento ao Terminal 3

- **Risco explorável imediato de SQL Injection encontrado:** **0/15** (todos os valores usam `?` e a única ordenação dinâmica é mediada por `USER_SORT_ALLOWLIST`).
- **Conformidade SAST estrita:** pendente apenas no módulo `apps/backoffice/` (Terminal 3). O padrão adotado no Terminal 4 (`SAVEPOINT_COMMANDS` em `src/db/client.ts` e ausência total de `${...}` em `db.prepare(...)`) demonstra que eliminar os 15 alertas é simples com strings SQL estáticas (`(? IS NULL OR col = ?)`).
