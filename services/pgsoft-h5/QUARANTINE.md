# Quarentena de Segurança — `services/pgsoft-h5` (`MISSION SECURITY-01`)

Este serviço foi **desativado e isolado da superfície executável e de builds distribuíveis** devido a múltiplos achados **CRITICAL** identificados na auditoria Terminal A (`origin/main @ c6b7db0b`):

- `AUDIT-A-CRIT-001`: manipulação clandestina de RTP, modo influencer e resultados forçados (`calls`, `allfunctions.ts`).
- `AUDIT-A-CRIT-002`: SQL Injection por interpolação direta em queries MySQL.
- `AUDIT-A-CRIT-003`: parâmetros `cs`/`ml` sem validação (aposta negativa) + autenticação cross-agent quebrada e leak de `secretKey`.
- `AUDIT-A-CRIT-004`: chaves privadas TLS/RSA commitadas (`server.key` / `src/server.key`).
- `AUDIT-A-CRIT-009`: 68 vulnerabilidades npm (`8 CRITICAL`), pacotes squatted/placeholder (`crypto`, `http`, `https`, `socketio`) e propriedade intelectual de terceiros.

## Títulos marcados como Indisponíveis no `apps/player`
`fortune-tiger`, `fortune-ox`, `fortune-mouse`, `fortune-dragon`, `fortune-rabbit`, `double-fortune`, `bikini-paradise`, `jungle-delight`, `ganesha-gold`, `dragon-tiger-luck`.

## Contenção Aplicada
1. Scripts `dev`, `build` e `start` bloqueados fail-closed no `package.json`.
2. Guardas fail-closed no topo de `src/index.ts` e `src/indexprod.ts`.
3. `POST /api/pg/launch` retorna `410 Gone` (`PGSOFT_SERVICE_QUARANTINED`) sem qualquer chamada externa.
4. `services/pgsoft-h5/` excluído no `.dockerignore` raiz e removido da navegação principal de `apps/player`.
