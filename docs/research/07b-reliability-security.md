# Pesquisa Técnica — Confiabilidade, Segurança e Readiness 07B (Terminal 2)

## 1. Análise Estática Go, Python e JS Local-Only
- **`go vet ./...`**: checagem idiomática oficial de tipos, locks e formatação.
- **`govulncheck ./...`**: banco oficial de vulnerabilidades Go por símbolo alcançável (`golang.org/x/vuln`), verificando tanto stdlib quanto módulos em `go.mod`.
- **`gosec ./...`**: detector SAST de CWEs em Go (permissões de arquivo `G302/G304`, conversões numéricas `G115`, tratamento de erro `G104`, criptografia `G401/G402`). Supressões cegas com `#nosec` são proibidas; cada alerta real deve ser corrigido ou justificado com evidência técnica.
- **Semgrep (`--metrics=off --no-git-ignore`)**: regra local dedicada `.semgrep/t02-security-rules.yml` garantindo scan efetivo sobre `internal/`, `cmd/`, `sim/simulator/`, `sim/tests/` e `load/` sem envio de telemetria nem upload de código.
- **Bandit (`sim/simulator/`)**: `assert` em código de produção Python falha silenciosamente quando executado com `python -O`, exigindo substituição de `B101:assert_used` (`models.py:241`) por guarda explícita `if ...: raise RuntimeError(...)`.

## 2. Proteção em Repouso e Integridade do `SeedWALStore`
- Sementes ativas de servidor antes da rotação são material crítico: arquivos/diretórios devem nascer e ser reforçados com `0700` (diretório) e `0600` (arquivo WAL), além de validação `os.Lstat` contra ataques por symlink.
- Arquivos `.tmp` órfãos deixados por queda durante `Compact()` devem ser removidos na inicialização sem corromper o WAL principal.
- Quando `GAME_ENGINE_SEED_WAL_KEY_HEX` (32 bytes / AES-256-GCM) estiver configurado, o campo `server_seed_hex` nunca é gravado em claro no WAL: grava-se `encrypted_server_seed` (`enc:v1:<nonce_hex>:<ct_hex>`) autenticado com AAD (`seed_id|session_id|server_seed_hash`), com falha fechada se a chave faltar ou não bater.

## 3. Durabilidade de Filesystem (`RoundStore` + `SeedWALStore`)
- Todo frame escrito no WAL carrega `seq` monotônico e checksum SHA-256 (`seq|payload`).
- Corrupção parcial no último registro sem `\n` (torn tail) é truncada para o último offset válido com `Sync()` em arquivo e diretório pai (`dir.Sync()`); corrupção no meio do arquivo é rejeitada fail-closed (`ErrTamperedRecord` / `ErrSeedWALTampered`).
- Na compactação (`Compact()`), o arquivo temporário `.tmp` deve receber todas as escritas, `tmp.Sync()` e `tmp.Close()` **antes** de fechar o descritor ativo, trocando atomicamente via `os.Rename` seguido de `dir.Sync()` e reabertura do descritor — nunca deixando `walFile == nil` em caso de erro de escrita.

## 4. Autenticação HS256 entre Serviços e Estabilidade de Runtime
- O Financial Core valida JWT HS256 (`iss=core-zero-pam`, `aud=core-zero-financial-core`, `sub`, `role` em `{player, service, admin}`, `exp`/`iat` com skew máximo de `30s`) e ignora `X-Actor-ID`.
- Credenciais administrativas (`role=admin` para débito de `system:house`) nunca devem ser usadas para contornar ownership de jogador: chamadas de carteira/reserva/captura do jogador propagam o `Bearer <JWT>` do próprio jogador (ou `service` API key quando em recuperação offline pós-expiração da sessão).
- Estabilidade contínua requer: `StartPruner` encerrando goroutine via `context.Context`, limite `MaxInFlight`, cache de carteiras limitado (`walletIDCache`), rotas normalizadas por allowlist em `/metrics` e remoção de `X-Actor-ID`.
