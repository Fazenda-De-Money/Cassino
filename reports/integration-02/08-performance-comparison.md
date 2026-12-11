# 08 — Performance (medida no HEAD integrado `d0fcc37f`)

- **Perfil:** 390×844 DPR2 mobile, CPU 4×, 150 ms RTT, 1,6 Mbps; `next start` (produção) em loopback; mediana de 5 amostras (`evidence/mobile-performance.json`).
- Os resultados das branches **não** foram reaproveitados.

| Rota | LCP INT-01 | LCP B (relatado) | **LCP integrado** | CLS | TBT (Lighthouse) | INP (mediana) | Lighthouse Perf / A11y / BP |
|---|---|---|---|---|---|---|---|
| Home `/` | 3244 ms | 1416 ms | **1392 ms** | 0,001 | 27 ms | 56 ms | 99 / 100 / 96 |
| Catálogo `/catalog` | 4884 ms | 1576 ms | **1568 ms** | 0,001 | 32 ms | 32 ms | **100** / 100 / 96 |
| Login `/login` | 2864 ms | 1012 ms | **1008 ms** | 0,0005 | 32 ms | 48 ms | 100 / 100 / 100 |

- **Metas:** LCP ≤ 2,5 s, CLS ≤ 0,05, TBT ≤ 200 ms e INP ≤ 200 ms são atendidas nas 3 rotas. O LCP do Lighthouse (simulado) fica entre 1,5 e 1,9 s.
- **BP 96:** o único item é o `401` de `/api/auth/me` para visitante no console. É uma sondagem de sessão esperada, não um erro funcional.

## SSR (sem bailout)
| Rota | Marcador de bailout | Cards no HTML do servidor | INT-01 |
|---|---|---|---|
| `/` | 0 | 21 | 0 |
| `/catalog` | 0 | 15 | 0 |
| `/catalog?cat=slots` | 0 | 6 | — |
| `/login`, `/register`, `/recover` | 0 | — (cena SSR) | — |

`useSearchParams()` existe só na ponte `LabUrlSync`, dentro de `<Suspense fallback={null}>` (`design-lab/state.tsx`).

## Transferência da Home (806 → 1071 KB)
| Medição (mesmo perfil, mediana de 3) | INT-01 (:3622) | INT-02 (:3822) |
|---|---|---|
| `load` + 3 s (janela usada nas duas missões) | 813 KB | 1070 KB |
| `load` + 20 s (página assentada) | **1495 KB** | **1401 KB** |

- **Conclusão: as medições não eram comparáveis.** Na INT-01 a Home sofria bailout de CSR e, em rede lenta, os cards só chegavam depois da janela de 3 s, então ficavam de fora da soma. Com SSR, os cards começam a baixar cedo.
- Com a página assentada, a INT-02 transfere **94 KB a menos**.
- **Acima da dobra (390 px DPR2):** o hero (`hero-mobile-768.webp`, 35 KB, `fetchpriority=high`) e 5 capas 480w (~85 KB cada, `loading=lazy`). A variante 480w é escolhida porque o card tem 128 px CSS × DPR2 = 256 px reais (a 240w ficaria borrada); reduzir comprometeria a arte, então não foi feito.
- **Preloads:** `esmeralda-simbolo.webp` serve o ChipPreloader oficial (já existia na INT-01). As variantes de navegação (`*-nav.webp`, 6 + 9 KB) são preloads automáticos do React 19, por serem `<img>` eager. Nenhum preload desnecessário de peso relevante; nada removido.

## Regressões encontradas e corrigidas durante a medição
1. `/api/auth/me` sem sessão deixava a requisição pendente no Chrome (corpo não lido): `3b49185e`.
2. React #418 em produção, introduzido pela 1ª versão do isolamento de preferências: `d0fcc37f`.
