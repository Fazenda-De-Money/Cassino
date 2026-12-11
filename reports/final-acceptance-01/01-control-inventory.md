# 01 — Inventário Completo de Controles (`426` Históricos + `23` Superfícies)

## 1. Reconciliação Histórica (`426` vs `36` vs Atual `1012`)

| Métrica | Contagem | Explicação de Escopo |
|---|---:|---|
| Auditoria inicial (`button-inventory.json`) | `426` | Nós DOM individuais em 16 rotas (`player-main`: 236, `player-design-lab`: 69, `backoffice`: 121) |
| `HOMOLOGATION-OPS-01` | `36` | Agrupamento por fluxos funcionais de alto nível (`31 FUNCTIONAL`, `4 BLOCKED`, `1 NOT_IMPLEMENTED`) |
| **`FINAL-ACCEPTANCE-01`** | **`1012`** | **`975` controles interativos vivos em `35` telas (`23` superfícies) + `36` removidos de `/admin` + `1 NOT_IMPLEMENTED`** |

### Destino dos `426` controles da auditoria inicial

- `FUNCTIONAL_FROM_START`: **`313`**
- `REMEDIATED_TO_FUNCTIONAL`: **`73`** (favoritos persistentes, limites, encerramento, aprovação Maker-Checker, banners/carrossel)
- `REMOVED_BY_DESIGN`: **`36`** (rota `/admin` removida do Player — HTTP `404`)
- `BLOCKED`: **`4`** (depósitos PIX/reais, indicação com bônus de depósito, ajuste de RTP)

## 2. Classificação Atual Consolidada (`1012` controles)

| Status | Quantidade | Observação |
|---|---:|---|
| `FUNCTIONAL` | `971` | Validados por clique/navegação/API real em Chrome headless |
| `PARTIAL` | `0` | — |
| `NOT_IMPLEMENTED` | `1` | Acesso administrativo privado em rede (`/admin/network`) |
| `BLOCKED` | `4` | Operações financeiras reais, Crash, PGSoft H5, ajuste RTP |
| `BROKEN` | `0` | Zero controles quebrados após correção em `/backoffice/rewards` |
| `REMOVED_BY_DESIGN` | `36` | Antigos 36 nós de `/admin` no app Player |

Detalhe completo por página disponível em [control-inventory.json](control-inventory.json).
