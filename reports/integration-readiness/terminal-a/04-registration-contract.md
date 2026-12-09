# 04 — Contrato Canônico de Cadastro e Política de Senha (NIST SP 800-63B)

- **Regra imutável:** o frontend **deve** refletir exatamente a política do servidor PAM (`apps/backoffice/src/lib/security/argon2.ts:3-63`), nunca relaxando `argon2.ts` para aceitar senhas legadas de 6 caracteres.

## 1. Contrato Efetivo no Servidor PAM (`argon2.ts`)

| Critério | Regra Efetiva (`validatePasswordStrength`) | Observação |
| --- | --- | --- |
| Comprimento mínimo | **12 caracteres** | `password.length < 12` -> rejeita (`400`) |
| Comprimento máximo | **128 caracteres** | `password.length > 128` -> rejeita (`400`) |
| Passphrases / Unicode / Espaços | **Permitidos integralmente** | Espaços internos e acentuação/Unicode aceitos sem bloqueio; rejeita apenas string feita quase só de espaços repetidos (`normalized.length < 12 && uniqueChars < 4`) |
| Colagem e gerenciadores de senha | **Permitidos** | Não bloquear `onPaste` nem exigir caracteres específicos que quebrem frases-passe |
| Diversidade mínima | **`>= 4` caracteres distintos** (`new Set([...password]).size >= 4`) | Evita `"aaaaaaaaaaaa"` |
| Blocklist normalizada | **21 termos** em `COMMON_WEAK_PASSWORDS` (`password1234`, `corezero2026`, `esmeralda123`, etc.) | Compara `toLowerCase()` e string sem espaços |
| Sequências triviais | `TRIVIAL_SEQUENCES` (4 sequências teclado/alfabeto/numéricas) | Bloqueia `"123456789012"`, `"abcdefghijkl"` |
| Composição arbitrária (A-Z, 0-9, símbolo) | **NÃO exigida** | Removida em `c7207430` conforme NIST SP 800-63B / OWASP ASVS |
| Hash | `argon2id` (`v=19`, `m=19456`, `t=2`, `p=1`, salt `16B`, tag `32B`) | Padrão criptográfico mantido |

- **Rotas servidoras vinculadas:** `POST /api/v1/auth/register`, `POST /api/v1/pam/password` e `POST /api/v1/auth/password-reset/confirm`.

## 2. Divergência Atual no Frontend Player e Correção Exigida

- Em `apps/player/src/lib/validation/register-validation.ts:47,86-102`, `evaluatePasswordRules` e `validatePassword` ainda validam `>= 6` caracteres, blocklist antiga de 7 termos e exigem `A-Z` + `a-z`.
- Além de `PlayerRegisterForm.tsx:27-31`, `SecuritySection.tsx:79` (alteração de senha) e `PlayerAuthEngine.tsx:160` (reset de senha) importam `validatePassword` do mesmo módulo.
- **Unificação em `INTEGRATION-01`:** atualizar `register-validation.ts` espelhando as regras de `argon2.ts` (12..128 chars, >=4 distintos, anti-sequência, 21 termos) e atualizar `RULE_CHIP_LABELS` em `PlayerRegisterForm.tsx` para eliminar toda contradição entre validação cliente e erro `400` do PAM.
