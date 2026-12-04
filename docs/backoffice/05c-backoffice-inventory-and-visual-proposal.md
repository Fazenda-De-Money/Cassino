# Auditoria Read-Only e Proposta Visual Independente — Backoffice CORE_ZERO (05C)

> **Escopo:** Auditoria estritamente somente leitura do `apps/backoffice` existente (`http://127.0.0.1:3000` preservado sem alterações). Nenhuma permissão administrativa ou alteração de auth foi implementada antes do handoff de segurança do Terminal 1.

## 1. Separação Arquitetural Obrigatória (Briefing Págs. 23–26)
- O Backoffice **NÃO é uma aba** do Player Frontend (`apps/player`).
- Possui origem dedicada (`admin.localhost` / `:3000`), cookies host-only, audience e revogação próprias, **MFA obrigatória** antes de sessão operacional e ausência de cadastro administrativo público.
- Tokens de player não podem abrir rotas nem APIs administrativas.

## 2. Inventário Existente em `apps/backoffice/`

### 2.1 Componentes (`src/components/` — 8 arquivos, 817 linhas totais)
| Arquivo | Exports Verificados | Papel Atual | Lacuna vs Briefing 23–26 |
| --- | --- | --- | --- |
| `layout/AppShell.tsx` | `AppShell` (`mode: "backoffice" \| "player"`) | Shell com sidebar administrativa e menu `/player` acoplado | Desacoplar `mode="player"` após migração |
| `ui/primitives.tsx` | `Button`, `Input`, `Select`, `Textarea`, `Badge`, `SectionPanel`, `KpiCard`, `Skeleton`, `AlertBanner` | Primitivos densos neutros (`40–140` linhas) | Faltam `PasswordInput` toggle e `Tabs` |
| `ui/ConfirmActionModal.tsx` | `ConfirmActionModal` | Confirmação crítica de ações sensíveis | Exigir reautenticação em ações maker-checker |
| `ui/DataSourceBadge.tsx` | `DataSourceBadge`, `DataSourceStatusKind` | Selo de origem conectada/indisponível | Manter distinção de métricas sintéticas |
| `ui/DataTable.tsx` | `DataTable`, `Column` | Tabela densa operacional | Padronizar paginação e filtro servidor |
| `ui/ErrorBoundary.tsx` | `ErrorBoundary` | Isolamento de falha visual | Preservar |
| `providers/ThemeProvider.tsx` | `ThemeProvider`, `useTheme` | Tema neutro | Preservar separado do Esmeralda |
| `providers/ToastProvider.tsx` | `ToastProvider`, `useToast` | Região de toasts operacionais | Preservar |

### 2.2 Rotas Atuais (`src/app/**/page.tsx` — 21 páginas)
- **Contexto Admin (`12` páginas):** `/backoffice`, `/backoffice/users`, `/backoffice/wallets`, `/backoffice/transactions`, `/backoffice/rounds`, `/backoffice/sessions`, `/backoffice/security-alerts`, `/backoffice/reconciliation`, `/backoffice/audit`, `/backoffice/permissions`, `/backoffice/rewards`, `/backoffice/settings`.
- **Entrada Pública (`4` páginas):** `/`, `/login` (atualmente mistura `LAB_ACCOUNTS` e redireciona `/player` vs `/backoffice`), `/register`, `/recover`.
- **Rotas Player Acopladas (`5` páginas legadas no `:3000`):** `/player`, `/player/controls`, `/player/rounds`, `/player/sessions`, `/player/wallet`.

## 3. Proposta Visual Independente — **Slate Operacional Denso**
Paleta neutra distinta do Player Esmeralda (zero vitrine comercial, zero cards de jogos):
- **Canvas:** `#0f1218` · **Sidebar/Superfície:** `#151a22` · **Painel:** `#1b212b` · **Borda:** `#2b3445` · **Acento Operacional (Azul Ardósia):** `#3b82f6` (`#ffffff` / contraste AA) · **Alerta:** `#d97706` · **Crítico:** `#dc2626`.

### Mapeamento das 12 Áreas Obrigatórias (Preview em `docs/backoffice/visual-proposal-05c/index.html`)
1. **Login administrativo:** tela dedicada `CORE_ZERO / ADMIN`, sem imagens de jogos, sem links do Player e sem cadastro público.
2. **MFA obrigatória:** desafio TOTP em sequência fechada (`Falha de MFA mantém acesso bloqueado`).
3. **Dashboard:** saúde dos serviços locais, contagens sintéticas rotuladas (`4` modelos congelados), fila maker-checker e zero KPI de receita real.
4. **Usuários:** busca paginada, inspeção de estado (`Ativo`/`Suspenso`), motivo obrigatório em ações sensíveis e ocultação de senhas/tokens.
5. **Papéis:** matriz RBAC somente leitura até handoff T1 (`Suporte`, `Operador`, `Auditor`, `Admin de Acesso`), sem auto-elevação.
6. **Sessões:** sessões ativas com dispositivo/expiração e revogação individual/global auditada.
7. **Catálogo:** listagem congelada `roulette_eu`, `slots_3x1`, `dice`, `coinflip` (`v1`, `spec_digest`) — **área nova ausente hoje**.
8. **Conteúdo:** fluxo `Rascunho → Revisão → Aceite local` separado da matemática — **área nova ausente hoje**.
9. **Relatórios:** exportação escopada com trilha de auditoria e sem dados sigilosos — **área nova dedicada**.
10. **Reconciliação:** consulta por `correlation_id` de divergências sem mutação direta de saldo.
11. **Segurança:** alertas operacionais, políticas de bloqueio e CSRF/sessão.
12. **Auditoria:** filtro por ator, ação, objeto, data e status com registros imutáveis.

## 4. Bloqueios Pré-Implementação (Handoff T1)
A implementação funcional aguarda entrega formal do Terminal 1 validando: isolamento de cookies/audience admin vs player, RBAC granular no BFF, aprovação dupla (maker-checker) e políticas RLS revisadas.
