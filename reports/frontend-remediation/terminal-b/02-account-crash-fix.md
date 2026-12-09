# Remediação de Crash da Conta (`TB-CRIT-002`) e Sanitização de Erros (`TB-HIGH-002`)

## Causa Raiz Confirmada (`TB-CRIT-002`)

1. Consumidores diferentes usavam a mesma cache key `["auth", "me"]` esperando formatos distintos (`ShellSessionActor` plano vs `{ authenticated, actor }`).
2. Ao entrar autenticado em `/account`, `/account/security` ou `/account/notifications`, `Avatar.tsx` executava `name.trim()` sobre `undefined`, disparando `TypeError` capturado por `apps/player/src/app/error.tsx`.

## Correção Aplicada (Commits `2714521e` e `d42af235`)

- Criado `apps/player/src/lib/auth/session-query.ts` centralizando:
  - `AUTH_QUERY_KEYS = { session: ["auth", "session"], pamProfile: ["pam", "profile"], ... }`
  - `parseAuthSessionPayload()` aceitando e normalizando ambos os formatos de resposta para `AuthSessionEnvelope` canônico (`status: "authenticated" | "unauthenticated" | "expired"`)
  - Hooks `useAuthSession()` e `useCanonicalSessionActor()` e invalidador `invalidateAuthSession()`
- Migrados todos os 9 consumidores (`AccountOverviewView`, `NotificationsSection`, `SecuritySection`, `FirstLoginBirthYearModal`, `ProfileSection`, `ResponsibleUseSection`, `PlayerAuthEngine`, `PlayerRegisterForm`, `PlayerShell`) e `canonical/session.ts`.
- Endurecido `apps/player/src/components/ui/Avatar.tsx` para tratar `name` ausente/`null`/`undefined`, `loading`, `expired` e `onError` em imagem sem lançar exceção e sem inventar identidade.

## Sanitização de Erros (`TB-HIGH-002`)

- `apps/player/src/app/error.tsx`: removido `{error.message}` técnico; exibe mensagem amigável e código `error.digest` quando presente.
- `apps/player/src/app/api/auth/me/route.ts`: removida citação à porta interna `:3000`.
- `apps/player/src/lib/server/wallet-service.ts`: adicionado `sanitizeUpstreamWalletDetail()` para impedir exposição de `FINANCIAL_CORE_TOKEN_SECRET`, `HS256` ou `127.0.0.1` ao cliente.

## Verificação

- Vitest: `tests/unit/auth-session-and-avatar.test.tsx` (`4/4` testes passando em `jsdom`).
- Playwright autenticado no Player live (`:3522`): `0` crashes e `0` `pageerror` em `/account`, `/account/security`, `/account/notifications`, `/account/preferences`, `/account/profile` e `/account/support`. Screenshot: `screenshots/02-player-_account.png`.
