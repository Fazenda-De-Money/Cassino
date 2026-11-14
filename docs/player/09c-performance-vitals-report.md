# Relatório de Performance, Runtime e Web Vitals (`09C` vs Baseline `08A`)

**Ambiente Medido:** processos reais em produção (`next start -H 127.0.0.1`) com Chromium Headless CDP (`1280x800`), zero alteração no Back-Office.

---

## 1. Métricas de Servidor e Memória vs Baseline 08A

| Métrica | Baseline `08A` | Observado `09C` | Delta / Observação |
| :--- | ---: | ---: | :--- |
| Back-Office (`:3000`, PID `411204`) RSS pós-carga | `149.660 KB` | `157.796 KB` (`PSS 91.224 KB`) | Estável em processo contínuo (`p95 /login: 4,77 ms`) |
| Back-Office Chunks em disco | `797.940 B` | `797.940 B` | `0 B` de alteração |
| Player (`:3002`, PID `485472`) RSS inicial | — | `129.440 KB` (`PSS 67.597 KB`) | Inicialização leve |
| Player (`:3002`) RSS pós-carga (25 req/rota) | `177.928 KB` | `170.008 KB` (`PSS 105.560 KB`) | `-7.920 KB` menor apesar de novas rotas BFF |
| Player Chunks totais em disco | `802.507 B` | `1.838.043 B` | `+1.035.536 B` concentrado em chunks lazy WebGL (`pixi.js`) |
| Latência HTTP `/`, `/catalog`, `/simulation` | — | avg `1,73–3,58 ms` (`p95 <= 4,28 ms`) | — |
| Latência APIs `/api/catalog`, `/api/services/health` | — | avg `4,35–5,47 ms` (`p95 <= 7,14 ms`) | Timeout loopback protegido |

---

## 2. Web Vitals, Code Splitting PixiJS v8 e FPS (`measure-web-vitals.mjs`)

| Rota | LCP | CLS | Interação / INP Proxy | Chunks JS Carregados | PixiJS WebGL no Chunk? |
| :--- | ---: | ---: | ---: | ---: | :--- |
| `/` (Home) | `52 ms` | `0` | — | `22` (`684.883 B`) | **NÃO (`pixiLeakOnHome: false`)** |
| `/catalog` | `108 ms` | `0,0892` | — | `22` (`684.883 B`) | **NÃO** |
| `/simulation` | `36 ms` | `0` *(reduzido de `0,4942` após `<Skeleton>`)* | — | `22` (`684.883 B`) | **NÃO** |
| `/simulation/roulette_eu` | `52 ms` | `0` | `62,7 FPS` (`rAF`) | `39` (`1.721.880 B`) | **SIM (`+1.036.997 B` lazy)** |
| `/verification` | `32 ms` | `0` | `54,71 ms` | `22` (`684.883 B`) | **NÃO** |

### Diagnóstico e Otimização Aplicada

1. A primeira execução detectou **CLS `0,4942`** em `/simulation` causado pela montagem assíncrona dos gráficos 09B abaixo do cabeçalho. Foram adicionados placeholders `<Skeleton>` reservados em `apps/player/src/app/simulation/page.tsx`, zerando o CLS medido para **`0`**.
2. A isolação por `next/dynamic(..., { ssr: false })` + `await import("pixi.js")` garantiu **`0 B` de código WebGL** em `/`, `/catalog`, `/simulation` e `/verification`, restringindo os chunks WebGL (`AbstractRenderer` / `WebGLRenderer`) apenas às rotas `roulette_eu` e `slots_3x1`.
3. O `JSHeapUsedSize` evoluiu de `4,94 MB` (`/`) para `15,73 MB` em `/simulation/roulette_eu` com módulo WebGL retido no cache de módulos ES do Chromium (`21,01 MB` pós-retorno sem coleta explícita de GC).
