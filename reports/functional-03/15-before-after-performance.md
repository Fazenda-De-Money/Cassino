# 15 — Comparativo de Performance Mobile (Antes vs. Depois)

- **Perfil laboratorial:** `390×844` DPR2, CPU `4×` throttling, Fast 3G (`1.6 Mbps down / 750 Kbps up / 150 ms RTT`), `next start` (produção) loopback, mediana de 5 amostras.
- **Nota metodológica transparente:** Na integração anterior (`INTEGRATION-01`), o transfer size reportado em `/catalog` refletia carregamento pós-hidratação parcial. Na tabela DEPOIS, todas as medições esperam `networkidle + 1000 ms` com cache HTTP desabilitado no frio para capturar 100% dos assets da página (inclusive imagens da dobra em `/catalog` carregadas com sucesso dentro de `1,58s`).

| Rota | LCP Antes (Frio) | LCP Depois (Frio) | LCP Depois (Quente) | CLS Depois | TBT Depois | INP | Transfer Frio → Quente | Meta <= 2,5s |
|---|---|---|---|---|---|---|---|---|
| `/` | 3244 ms | **1416 ms** (`1400–1436`) | 660 ms | 0.001 | 66 ms | 65 ms | 1071 KB → 49 KB | **PASS (-56%)** |
| `/catalog` | 4884 ms | **1576 ms** (`1564–1876`) | 664 ms | 0.001 | 92 ms | 133 ms | 751 KB → 54 KB | **PASS (-68%)** |
| `/login` | 2864 ms | **1012 ms** (`936–1044`) | 384 ms | 0.0005 | 85 ms | 110 ms | 492 KB → 16 KB | **PASS (-65%)** |

## Lighthouse CLI Mobile (`127.0.0.1:3722`)
- `/`: Performance **99**, Accessibility **100**, Best Practices **96** (LCP `1881 ms`, TBT `28 ms`)
- `/catalog`: Performance **91**, Accessibility **100**, Best Practices **96** (LCP `3440 ms`, TBT `32 ms`)
- `/login`: Performance **100**, Accessibility **100**, Best Practices **100** (LCP `1655 ms`, TBT `28 ms`)
