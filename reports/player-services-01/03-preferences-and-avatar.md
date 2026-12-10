# 03 — Preferências Persistentes e Avatar (`PLAYER-SERVICES-01`)

## 1. Matriz de Classificação (Conta vs Dispositivo)
- **Persistidas no servidor por conta (`player_account_preferences` em `player-account-preferences-service.ts`):**
  - Aparência/Acessibilidade: `theme`, `locale` (sincronizado também com `users.locale`), `graphics_quality`, `reduced_motion`, `avatar_style`.
  - Áudio: `sound_enabled`, `music_enabled`, `sfx_enabled`, `master_volume`.
  - Listas de uso: `favorite_ids_json`, `recent_game_ids_json`.
  - Preferências de alertas operacionais: `notify_support_reply`, `notify_ticket_status`, `notify_security`, `notify_account`, `notify_institutional`.
- **Somente locais/transitórias (`useUiStore` em `apps/player/src/stores/ui-store.ts`):**
  - Estado de menu mobile (`mobileNavOpen`), fila de toasts, e fallback anônimo (`anon`) para visitantes não autenticados, preservando buckets separados por `prefsOwner` (`owners` no `localStorage`).
- **Prevenção de regressão de hidratação:** `PreferencesOwnerSync` em `QueryProvider.tsx` mantém `useCanonicalSessionActor(false)` (não dispara `/api/auth/me` na raiz) e só consulta `/api/pam/preferences` após existir `actor.id` resolvido.

## 2. Avatar Persistente com Recorte (`AvatarUploader.tsx` + `player-avatar-service.ts`)
- **Conformidade com CSP:** por política do Terminal A (`img-src 'self' data:` sem `blob:`), o recorte local lê arquivos exclusivamente via `FileReader.readAsDataURL` e renderiza prévia quadrada `256x256` em `<canvas>` exportando WebP (`PUT /api/pam/avatar`).
- **Ciclo completo:** upload inicial (`version = 1`), substituição (incrementa `version = version + 1` e exclui o arquivo antigo via `deletePrivateFile`), e remoção (`DELETE /api/pam/avatar`) com retorno automático para `<Avatar>` por iniciais em `ShellA.tsx`, `ProfileSection.tsx` e `AccountOverviewView.tsx`.
