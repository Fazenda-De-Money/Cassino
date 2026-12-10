# 09 — Auditoria de Configurações da Conta

| Configuração / Recurso | Rota | Classificação | Comportamento Verificado (Refresh / Logout / Troca A→B) |
|---|---|---|---|
| Nome de exibição, Idioma, Região, Fuso | `/account/profile` | **PERSISTED_SERVER_SIDE** | `PATCH /api/pam/profile`; mantido após refresh, logout/relogin A e isolado da conta B |
| Estilo de avatar (3 opções) | `/account/profile` | **LOCAL_PREFERENCE** | `useUiStore` (`localStorage`); badge explícito `Local (navegador)` |
| Senha, MFA TOTP, Sessões Ativas | `/account/security` | **PERSISTED_SERVER_SIDE** | PAM `/api/pam/password`, `/mfa/*`, `/sessions/*` |
| Idioma em Preferências (autenticado) | `/account/preferences` | **PERSISTED_SERVER_SIDE** | `PATCH /api/pam/profile` (`en-US` persistido após logout/relogin) |
| Tema, Áudio, Qualidade gráfica, Movimento reduzido | `/account/preferences` | **LOCAL_PREFERENCE** | `useUiStore` (`localStorage`) |
| Consentimentos (Alertas, Métricas, Recomendações) | `/account/privacy` | **PERSISTED_SERVER_SIDE** | `PATCH /api/pam/privacy` |
| Central de Notificações (feed real) | `/account/notifications` | **PERSISTED_SERVER_SIDE** | Leitura real `/api/pam/activity` + `/sessions` (status "lida" é **LOCAL_PREFERENCE**) |
| Limites, Pausa voluntária, Autoexclusão, Encerramento | `/account/responsible-use` | **PERSISTED_SERVER_SIDE** | `PATCH /api/pam/limits` e `POST` controles de conta no PAM |
| FAQ e Atalhos | `/account/support` | **FRONTEND_ONLY** | Busca e autoatendimento funcionais |
| Abertura de Chamados / Chat Humano | `/account/support` | **NOT_IMPLEMENTED** | Aviso explícito na tela; especificado em `13-support-module-specification.md` |
