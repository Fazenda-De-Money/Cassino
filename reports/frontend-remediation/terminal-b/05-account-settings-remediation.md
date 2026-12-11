# Ajustes na Central de Conta e Configurações (`TB-MED-001`)

## Melhorias Implementadas (`Commit 9120c755`)

1. **`apps/player/src/components/account/PreferencesSection.tsx`**:
   - Campo **Idioma da interface** conectado a `PATCH /api/pam/profile` quando autenticado, mantendo atualização imediata em Zustand local (`useUiStore`).
   - Adicionados estados explícitos `Salvando idioma na conta…` / `Idioma sincronizado com a conta.` / erro com botão `Tentar novamente`.
   - Badges visuais separando **Conta PAM / Idioma PAM** (`locale`, notificações de segurança, métricas anônimas) de **Local (navegador)** (tema, qualidade gráfica, movimento reduzido, áudio).
2. **`apps/player/src/components/account/ProfileSection.tsx`**:
   - Badge `Conta PAM` para dados cadastrais e `Local (navegador)` para o seletor de estilo de avatar (`avatarStyle`), deixando clara a origem da persistência.
3. **`apps/player/src/components/account/SupportSection.tsx`**:
   - Aviso explícito informando que abertura de chamados e chat de atendimento humano permanecem indisponíveis nesta etapa de homologação, mantendo FAQ pesquisável e links de autoatendimento ativos.

## Verificação Real (Playwright em `:3522`)

- Login no Player, acesso a `/account/preferences`, alteração de idioma para `en-US`, recarregamento completo (`page.reload`) -> idioma `en-US` persistido via PAM (`localePersistedEnUs: true`), seguido de restauração para `pt-BR`. Screenshot: `screenshots/02-player-_account_preferences.png`.
