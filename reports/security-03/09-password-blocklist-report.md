# Relatório de Blocklist Ampliada de Senhas — RR-03

- **Arquivo principal:** `apps/backoffice/src/lib/security/password-blocklist.ts` conectado a `validatePasswordStrength()` em `apps/backoffice/src/lib/security/argon2.ts`.
- **Proveniência e licença verificadas:** derivado de [`danielmiessler/SecLists`](https://github.com/danielmiessler/SecLists) (`Passwords/Common-Credentials/xato-net-10-million-passwords-10000.txt`, licença **MIT**, commit fixado `71e15663e90f800cfe7b48dd321387537316fb6a`), contendo 2.400 entradas `>= 6` chars + radicais de domínio em conjunto estritamente offline.
- **Zero envio externo:** nenhuma senha (completa ou parcial) é enviada a APIs externas ou HIBP remoto.

## Regras Aplicadas (NIST SP 800-63-4 / OWASP ASVS — escopo local de composição)
1. Comprimento obrigatório `12..128` caracteres + ao menos `4` caracteres distintos.
2. Bloqueio exato contra o corpus de `2.400+` senhas comprometidas.
3. Normalização contra variações previsíveis: remoção de sufixos/prefixos numéricos/símbolos e normalização *leetspeak* (`@->a`, `4->a`, `3->e`, `1/!->i`, `0->o`, `$/5->s`, `7->t`) comparadas contra radicais alfabéticos comprometidos.
4. Bloqueio de sequências numéricas/teclado (`01234567890123456789`, `qwertyuiop`, etc.) e padrões repetidos (`abcabcabcabc`).
5. Verificação contextual contra e-mail, `displayName` e `syntheticHandle` nos fluxos de criação/alteração/provisionamento admin.
6. Preservação integral de frases-passe longas, Unicode (`café serra azul 2026!`), colagem em gerenciadores, Argon2id (`verifyAgainstDummy`), rate limiting e proteção contra enumeração.

> **Nota:** A melhoria reduz aceitação de senhas previsíveis e comprometidas comuns offline, sem declarar conformidade integral automática com todos os controles da NIST SP 800-63-4.
