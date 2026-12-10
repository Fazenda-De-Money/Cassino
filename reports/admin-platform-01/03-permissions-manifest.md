# Manifesto de permissões (para o Terminal A)

Fonte no código: `apps/backoffice/src/lib/cms/capabilities.ts`. Autorização sempre no servidor (`authorizeRequest`), fail-closed: sem a permissão → 403, sem sessão → 401. A UI apenas esconde botões.

O registro central do SECURITY-03 (worktree `Cassino-security-03`, commit `47429cd5`, bootstrap v2) **já define** as permissões-alvo abaixo, mas **ainda não está integrado nesta base**. Até a integração, cada capacidade usa uma permissão interina já existente — nenhuma alteração foi feita em RBAC/bootstrap.

| Capacidade | Permissão-alvo (SECURITY-03) | Interina nesta base | MFA step-up | Usada em |
|---|---|---|---|---|
| content.read | `admin:content:read` | `admin:settings:read` | não | listar/ler itens, diff, assets, relatório de conteúdo publicado |
| content.draft | `admin:content:write` | `admin:settings:write` | sim | criar, editar rascunho, enviar p/ revisão, upload, rollback |
| content.review | `admin:content:publish` | `admin:approvals:decide` | sim | aprovar/rejeitar (checker ≠ autor/editor) |
| content.publish | `admin:content:publish` | `admin:approvals:decide` | sim | publicar localmente (checker ≠ autor/editor) |
| content.archive | `admin:content:archive` | `admin:approvals:decide` | sim | desativar/arquivar |
| content.assets.purge | `admin:content:archive` | `admin:settings:write` | sim | limpeza de órfãos |
| analytics.read | `admin:analytics:read` | `admin:dashboard:read` | não | painel, monitoramento, relatórios agregados |
| reports.export | `admin:analytics:export` | `admin:audit:read` | sim | exportação CSV (auditada) |
| reports.audit | `admin:audit:read` | `admin:audit:read` | não | auditoria de conteúdo, atividade administrativa |

## Pedidos ao Terminal A
1. Ao integrar SECURITY-03, trocar `capabilityPermission()` para devolver `target` (1 linha) e remover o `shortcut:`.
2. Confirmar que o perfil revisor (COMPLIANCE tem `admin:content:publish` sem `write`) é intencional — ele é o checker natural do maker-checker.
3. Avaliar a segregação estática `admin:analytics:read` ≥ FINANCIAL_ANALYST: hoje SUPPORT vê o painel pela interina `admin:dashboard:read`; após a troca deixará de ver (mais restritivo — esperado).

Maker-checker independe de permissão: o servidor rejeita (403 `CMS_SELF_REVIEW_FORBIDDEN`) quem criou ou editou a versão.
