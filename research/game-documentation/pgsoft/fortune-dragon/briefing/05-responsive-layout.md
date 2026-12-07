# 05 — Layout Responsivo: Fortune Dragon

## 1. Viewport Alvo e Plataformas Suportadas
- **Resolução Ótima Oficial:** `1080×2340 px`, proporção obrigatória **`19.5:9`** `[DOCUMENTADO — p. 4]`.
- **Plataformas:** `iOS, Android, HTML5, MacOS, Windows` `[DOCUMENTADO — p. 4]`.
- **Orientação:** Retrato (*portrait*) nativa em Main Game e Fortune Dragon Feature `[DOCUMENTADO — p. 5, 6, 7]`.

## 2. Matriz de Zonas Verticais (Retrato 19.5:9)
Proporções verticais inferidas dos screenshots oficiais `[INFERIDO]`:

| Zona Vertical | Main Game (% Altura) | Fortune Dragon Feature (% Altura) | Status |
| :--- | :--- | :--- | :--- |
| Cabeçalho + Topo | ~10% (barra status + pagode) | ~26% (portal solar + Dragão + 3 slots mult.) | `[DOCUMENTADO — p. 6, 7]` / `[INFERIDO]` |
| Grade 3×3 | ~38% (com marcadores `1..5`) | ~38% (grade 3×3 mantida centralizada) | `[DOCUMENTADO — p. 6, 7]` / `[INFERIDO]` |
| Zona Multiplier / Sure Win | ~22% (globo esq. + Dragão + `SURE WIN`) | *Migrada para o topo expandido* | `[DOCUMENTADO — p. 6, 7, 8]` / `[INFERIDO]` |
| Ticker + Telemetria | ~12% (faixa azul + `Wallet`/`Bet`/`Win`) | ~14% (faixa `TOTAL WIN` + telemetria) | `[DOCUMENTADO — p. 6, 7]` / `[INFERIDO]` |
| Rodapé / Controles | ~18% (`TURBO`, `-`, `SPIN`, `+`, `AUTO`, `≡`) | ~22% (display `Fortune Spin: N`) | `[DOCUMENTADO — p. 6, 7]` / `[INFERIDO]` |

## 3. Adaptação por Dispositivo e Safe Areas
- **Mobile Portrait (19.5:9):** A transição entre Main Game e Feature preserva o alinhamento horizontal da grade 3×3 enquanto troca a posição do Multiplier Reel (base ↔ topo) `[DOCUMENTADO — p. 6, 7]` / `[INFERIDO]`.
- **Desktop (`MacOS, Windows, HTML5`):** Suporte ao atalho `<Space>` (inicia giro e mantém contínuo enquanto pressionado) `[DOCUMENTADO — p. 11]`.
- **Telas Largas (16:9):** Palco `19.5:9` preservado ao centro com áreas laterais preenchidas pelo fundo ou *pillarbox* `[INFERIDO]`.
- **Safe Areas:** Barra superior de status (`Fortune Dragon` / hora) respeita recorte superior; rodapé possui margem ampla sob o botão `SPIN` / `Fortune Spin` `[DOCUMENTADO — p. 6, 7]` / `[INFERIDO]`.
- **Breakpoints CSS / Scaling DPR:** Regras de breakpoint ou viewport mínimo não constam no PDF `[NÃO DOCUMENTADO]`.
