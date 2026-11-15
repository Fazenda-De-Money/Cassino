# Investigação de Performance e Consumo RSS — Missão 08A (Terminal 3)

Data: 2026-12-03
Escopo: Diagnóstico do crescimento `161.708 KB -> 191.452 KB` no `apps/backoffice` (06B -> 07A) e medições separadas ao vivo para Back-Office (`127.0.0.1:3000`) e Player Frontend (`127.0.0.1:3002`).

## 1. Causa Raiz do Aumento em 07A (`161.708 KB -> 191.452 KB`, `+29.744 KB`)

Inspeção direta via `/proc/320796/smaps_rollup` do processo da Missão 07A antes das otimizações:
- `Rss`: `194.516 KB` (`Pss`: `139.751 KB`, `RssAnon` privado: `112.168 KB`, `Shared_Clean`: `58.896 KB`, `Private_Clean`: `23.436 KB`).
- Fatores identificados:
  1. **Aquecimento de rotas + pool HTTP `undici`**: na 06B o `:8080` estava offline (fail-fast imediato); na 07A o daemon passou a emitir JWTs HS256, manter sockets HTTP persistentes com `:8080` e aquecer módulos criptográficos (`crypto.createHmac` / `randomUUID`) e rotas `/api/v1/admin/*`.
  2. **Cache SQLite sem teto explícito**: `src/db/connection.ts` não definia `PRAGMA cache_size`, permitindo expansão do page cache em consultas de auditoria/reconciliação.
  3. **Bundle/Client boundary**: `DataSourceBadge.tsx` carregava `"use client"` sem necessidade (sem hooks ou eventos) e `next.config.ts` não aplicava `experimental.optimizePackageImports: ["lucide-react"]`.
  4. **Timers retidos no ToastProvider**: `setTimeout` sem limpeza no `unmount` ou descarte manual retinha closures na árvore cliente.

## 2. Otimizações Aplicadas

- `apps/backoffice/next.config.ts`: habilitado `experimental: { optimizePackageImports: ["lucide-react"] }`.
- `apps/backoffice/src/components/ui/DataSourceBadge.tsx`: removido `"use client"` desnecessário.
- `apps/backoffice/src/components/providers/ToastProvider.tsx`: mapa de timers com limpeza explícita em `dismiss` e `unmount`.
- `apps/backoffice/src/db/connection.ts`: adicionado `PRAGMA cache_size = -4096;` (~4 MB).
- `apps/player`: `PresentationStage` carregado sob demanda (`next/dynamic` `ssr: false`), zero bibliotecas redundantes (`Phaser`/`PixiJS` descartados na 08A), `staleTime: 15_000` e `refetchOnWindowFocus: false` no TanStack Query.

## 3. Benchmarks Separados (Medição Real via `scripts/measure-runtime-metrics.mjs`)

| Aplicação | Porta | `.next/static/chunks` | RSS Cold | RSS Pós-Carga | PSS Pós-Carga | Principais Latências Médias |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| **Back-Office (07A antes)** | `:3000` | `819.864 B` | — | `194.516 KB` | `139.751 KB` | `/api/v1/admin/dashboard` `8,72 ms` |
| **Back-Office (08A otimizado, PID `411204`)** | `:3000` | `797.940 B` (`-21.924 B`) | `130.528 KB` | `149.660 KB` (`-44.856 KB`) | `85.968 KB` | `/login` `3,51 ms` · `/csrf` `1,62 ms` |
| **Player Frontend (08A, PID `412238`)** | `:3002` | `802.507 B` | `126.676 KB` | `177.928 KB` | `113.666 KB` | `/` `2,25 ms` · `/catalog` `1,44 ms` · `/simulation` `1,52 ms` · `/api/services/health` `4,63 ms` |

Resultado: o Back-Office administrativo não foi degradado pelo novo frontend — reduziu `-21.924 bytes` em chunks JS estáticos e operou entre `130,5 MB` e `149,7 MB` RSS (`85,9 MB` PSS).
