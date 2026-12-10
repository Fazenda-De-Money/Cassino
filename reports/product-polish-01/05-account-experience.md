# 05 — Login, Cadastro, Recuperação e Minha Conta (`ACCOUNT_STATUS = VERIFIED_LOCAL`)

- **Telas revisadas:** `/login`, `/register`, `/recover`, `/account`, `/account/profile`, `/account/preferences`, `/account/security`, `/account/notifications`, `/favorites` e `/recent`.
- **Ajustes realizados:**
  - `EsmeraldaPillInput` atualizado para `text-base` (`16 px`), eliminando campos `14 px` em login, cadastro, MFA TOTP e recuperação ([EsmeraldaPillField.tsx](../../apps/player/src/components/auth-18c/EsmeraldaPillField.tsx)).
  - Botão secundário `Entrar` no fluxo de cadastro expandido para `min-w-11 min-h-11` (`44×44 px`); adicionado `aria-busy` nos envios de formulário e indicadores ao vivo de requisitos de senha também na etapa de redefinição de senha (`/recover`) ([PlayerAuthEngine.tsx](../../apps/player/src/components/auth-18c/PlayerAuthEngine.tsx)).
  - Rate limiting, CSRF, MFA TOTP, blocklist de senhas, proteção anti-enumeração e expiração de tokens mantidos intactos e validados em teste.
