# Performance (antes × depois, mesmo método)

Build de produção do Player no commit base `9c7342fd` (worktree temporário, removido) e no HEAD do branch. Soma dos chunks JS/CSS referenciados pelo HTML pré-renderizado, gzip -9.

| Rota | Render antes | Render depois | JS gzip antes | JS gzip depois | Δ | CSS gzip Δ |
|---|---|---|---|---|---|---|
| `/` | estático (○) | estático + ISR 60 s (○) | 244 404 B | 246 032 B | **+1 628 B (+0,67%)** | +170 B |
| `/ajuda` | — | estático + ISR 60 s | — | 240 373 B | nova | — |

- SSR preservado: a home continua pré-renderizada; nenhum fetch no carregamento inicial do navegador.
- Conteúdo do CMS: 1 fetch servidor→servidor com timeout 400 ms e cache de dados 60 s + invalidação na publicação; fallback imediato em falha.
- Imagens: WebP com variantes (1280/1920 desktop; 390/768 mobile), `srcset`, cache `max-age=3600, stale-while-revalidate=86400`.
- Telemetria: um beacon de ~1,6 KB gzip, envio em lote (≤25) por `sendBeacon` no `pagehide` ou a cada 10 s.
- Gráficos e painel: só no Backoffice; nenhum chunk do Player contém código de dashboard.
- Web Vitals coletados pela própria telemetria na execução E2E final (loopback, 1 amostra cada — só indicativo): home desktop LCP 88 ms, FCP 124 ms, CLS 0, TTFB 5 ms; home mobile LCP 124 ms, CLS 0,001.
