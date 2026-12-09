# Segurança no Navegador & Varredura de Segredos (`gitleaks`)

## Inspeção Real no Browser (`http://127.0.0.1:3522/`)

- **Cookies expostos no contexto anônimo Home:** `0` (`localStorageKeys: []`, `sessionStorageKeys: []`).
- **Headers HTTP medidos na resposta HTML principal:**
  - `Content-Security-Policy`: presente (`default-src 'self'; script-src 'self' 'unsafe-inline'; ...`). Nota: hardening de nonces e HSTS em proxy TLS seguem no handoff do Terminal A/T2 (`TB-HIGH-008`).
  - `X-Frame-Options`: `DENY`
  - `X-Content-Type-Options`: `nosniff`
- **Vazamento em APIs `/api/*`:** `leakedTokensInApiResponses: []` — nenhum segredo (`FINANCIAL_CORE_TOKEN_SECRET`, `HS256`, `:3000`) aparece nas respostas ou UI.
- **Erros HTTP 5xx capturados durante navegação:** apenas `503 http://127.0.0.1:3522/api/aviador/state` (esperado enquanto Game Engine/Financial Core estão desligados na porta `3599`; zero erros JS não tratados `playerPageErrors: []`).

## Scan `gitleaks` na Branch (`origin/main..HEAD`)

- Comando: `mise x gitleaks@8.30.1 -- gitleaks git --log-opts="origin/main..HEAD" --no-banner -v`
- Resultado observado: **`16 commits scanned. scanned ~114799 bytes (114.80 KB) in 150ms. no leaks found`**.
- **Ressalva do histórico prévio:** os 15+ achados históricos da `origin/main` (`services/pgsoft-h5/*.key`, `TB-CRIT-004`) pertencem ao escopo do Terminal A / histórico anterior e permanecem sob bloqueio antes de qualquer push público.

## Ferramentas Não Executadas (`NOT_INSTALLED`)

- `semgrep`: binário não instalado na máquina (`NOT_EXECUTED`).
- `zaproxy`: binário não instalado na máquina (`NOT_EXECUTED`).
