# 08 — Inventário de Controles (`Player` e `Backoffice`)

Varredura automatizada em `e2e-controls-multidevice.mjs` usando Chrome headless contra `127.0.0.1:4222` (Player) e `localhost:4223` (Backoffice), com interação em filtros, chips, modais, formulários, navegação e estados de erro/bloqueio (`control-inventory.json`).

## Resumo por Classificação (`36` controles verificados)

| Classificação | Quantidade | Escopo |
|---|---:|---|
| **`FUNCTIONAL`** | `31` | Player (`/`, `/catalog`, filtros/limpar filtro, chips, favoritar, modal ficha, `/favorites`, `/recent`, `/account`, preferências, suporte, `/ajuda`, runtime sem erros 500) + todas as `16` rotas e painéis do Backoffice + WebAuthn + Observabilidade + relatórios |
| **`BLOCKED`** | `4` | Player `/demos/crash` (aviso sem iframes), `/jogos/pg` (quarentena), `POST /api/pg/launch` (`410`), Backoffice `/backoffice/catalog` (`9` marcadores de bloqueio) |
| **`NOT_IMPLEMENTED`** | `1` | Acesso administrativo privado em rede (VPN/Zero Trust/mTLS — documentado apenas, pendente de infraestrutura) |
| **`PARTIAL`** | `0` | N/A nesta lista de controles interativos (pendências estruturais detalhadas em `04` e `17`) |
| **`DISABLED`** | `0` | N/A (elementos desativados cobertos sob `BLOCKED`) |
| **`BROKEN`** | `0` | Zero controles quebrados encontrados |
