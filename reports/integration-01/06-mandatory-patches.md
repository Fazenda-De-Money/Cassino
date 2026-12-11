# 06 — Patches obrigatórios

## CSRF (patches 1–3, `658b1b34`)
- `ImperialTigerOfficialGame`, `ObsidianBullOfficialGame` e `EmeraldStageWorkspace` passam a enviar `x-csrf-token: readCsrfToken()`.
- O erro usa `sessionErrorMessage()`: 401 → "Entre na sua conta para jogar."; 403 → "Sua sessão foi atualizada. Recarregue a página e tente de novo."
- A aposta otimista continua sendo estornada em caso de erro.
- Validação de Origin e `Sec-Fetch-Site` intacta; sem token fixo e sem bypass.

## Senha (patch 4, `2e56bed8`)
- `register-validation.ts` espelha `validatePasswordStrength` do PAM: 12–128 caracteres, ≥ 4 caracteres distintos, mesma blocklist de 21 termos e as 4 sequências triviais. Sem regra de composição.
- UI: chips "12+ caracteres / 4+ distintos / Sem sequência/comum" e rótulos "mínimo 12".
- Teste de paridade com 11/128/129 caracteres, frase-passe e Unicode.
- No servidor: 11 caracteres → 400, blocklist → 400, frase-passe → 201, troca para 10 caracteres → 400.
- Não se afirma conformidade integral com o NIST SP 800-63B: só o comprimento e a blocklist foram verificados.

## Cookies no logout (`80307d2c`, `fc7051f8`)
- `clearPlayerSessionCookies(res, req)` produz o mesmo atributo `Secure` atrás de proxy.
- Um 403 de CSRF/Origin não apaga mais os cookies.
