# 10 — Inventário de módulos do Backoffice e configurações pessoais

- **Critério:** HTTP 200 não é prova de funcionamento.
- **FULLY_FUNCTIONAL** exige, verificados ao vivo no stack :3823 com sessão MFA real (`evidence/backoffice-modules-live.json`, 31/31):
  - leitura de dados reais do PAM (SQLite) ou do FC;
  - escrita persistida, quando o módulo escreve;
  - controle de acesso.

## Backoffice
| Módulo | Classificação | Evidência ao vivo / motivo |
|---|---|---|
| Login | FULLY_FUNCTIONAL | senha errada → 401; login → `mfaRequired`; cookie de Player → 401 |
| MFA | FULLY_FUNCTIONAL | TOTP válido → 200; código errado → 401; replay → 401; lockout anti força bruta → 429 após falhas repetidas |
| Dashboard | PARTIAL | `GET /admin/dashboard` 200 com contagens reais do PAM; indicadores de negócio são sintéticos de laboratório |
| Users | FULLY_FUNCTIONAL | listagem real, e-mail mascarado na API; `revealEmail` só com `read_pii` + MFA + log (testes de A) |
| Permissions | FULLY_FUNCTIONAL | 111 grants servidos pelo bootstrap (também sem seed); alteração só via maker-checker |
| Maker-checker | FULLY_FUNCTIONAL | PATCH → 202 pendente; valor inalterado; auto-aprovação 403; 2º operador com MFA → 200; valor persistido |
| Alerts | FULLY_FUNCTIONAL | `security-alerts` 200 com alertas emitidos pelo guard |
| Sessions | FULLY_FUNCTIONAL | sessões reais do PAM; revogação coberta por teste de integração |
| Audit | FULLY_FUNCTIONAL | trilha append-only; `audit/verify` → `valid:true`, 75 eventos encadeados |
| Catalog | FULLY_FUNCTIONAL (somente leitura) | governança estática reconciliada 1:1 com o runtime do Player (relatório 09); sem edição — por desenho |
| Content (CMS) | FIXTURE_ONLY | `PREVIEW_LOCAL_FIXTURE`; sem backend nem persistência (especificação 11 de B; próxima missão) |
| Reports | PARTIAL | 1ª seção: snapshot real do PAM (somente leitura); seções 4–5: agregado **sintético** rotulado, não é estatística real |
| Settings | FULLY_FUNCTIONAL | `env_settings` real; escrita só via maker-checker; validação de faixa; MFA não desativável em produção |
| Wallets / Transactions / Rounds / Rewards / Reconciliation | PARTIAL | leitura real (200 com dados); escopo FCRED de laboratório, sem operação monetária |

## Configurações pessoais do Player
| Item | Persistência | Isolamento entre contas | Status |
|---|---|---|---|
| Idioma | `localStorage` do dispositivo | compartilhado no dispositivo (por desenho) | PARTIAL: não persiste no PAM |
| Avatar local (estilo) | `localStorage`, bucket por `actor.id` | isolado (corrigido em `d7abfbd1`) | PARTIAL: só local |
| Tema | `localStorage` do dispositivo | compartilhado no dispositivo | PARTIAL |
| Áudio / gráficos / movimento | `localStorage` do dispositivo | compartilhado no dispositivo | PARTIAL |
| Notificações (lidas/dispensadas) | `localStorage`, bucket por `actor.id` | isolado (corrigido) | PARTIAL: só local |
| Favoritos / Recentes | `localStorage`, bucket por `actor.id` | isolado (corrigido; A→B→A provado ao vivo) | PARTIAL: só local |
| Privacidade / limites / autoexclusão | PAM (servidor) | por conta, com BOLA check | FULLY_FUNCTIONAL |
| Sessões (listar/revogar) | PAM (servidor) | por conta | FULLY_FUNCTIONAL |
| Ocultar saldo | `localStorage` do dispositivo | compartilhado (preferência de privacidade visual) | PARTIAL |

### Defeito encontrado e corrigido (pré-existente, presente desde antes de A e B)
- **Sintoma:** a conta B via, no mesmo navegador, os favoritos e recentes da conta A (`evidence/identity-switch-preferences.json`).
- **Correção:** `d7abfbd1` cria buckets privados por identidade, sem apagar dados.
- **Ajuste:** `d0fcc37f` faz o vínculo apenas observar a sessão. A 1ª versão disparava `/api/auth/me` na raiz e causava React #418 em produção; a regressão foi detectada pela bateria de viewports e corrigida.
- **Pendente (não implementado, YAGNI nesta missão):** persistir preferências no PAM para sincronizar entre dispositivos.

## Totais (Backoffice)
- FULLY_FUNCTIONAL: 10 (Login, MFA, Users, Permissions, Maker-checker, Alerts, Sessions, Audit, Catalog, Settings).
- PARTIAL: 3 (Dashboard, Reports, grupo financeiro somente leitura).
- FIXTURE_ONLY: 1 (Content).
- BACKEND_MISSING: 0.
- BLOCKED: 0.
