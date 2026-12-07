# 05 — Layout Responsivo: Fortune Snake

## 1. Viewport Alvo e Plataformas Suportadas
- **Resolução Ótima Oficial:** `1080×2340 px`, proporção obrigatória **`19.5:9`** `[DOCUMENTADO — p. 4]`.
- **Plataformas:** `iOS, Android, HTML5, MacOS, Windows` `[DOCUMENTADO — p. 4]`.
- **Orientação:** Retrato (*portrait*) nativa em toda a documentação visual `[DOCUMENTADO — p. 5, 6, 7]`.

## 2. Matriz de Zonas Verticais (Retrato 19.5:9)
Proporções verticais derivadas visualmente das capturas oficiais `[INFERIDO]`:

| Zona Vertical | % Altura Est. | Conteúdo no Main Game | Conteúdo na Feature | Status |
| :--- | :--- | :--- | :--- | :--- |
| Topo Cênico | ~16% | Barra status + palco + cobra topo | Cobra c/ óculos + topo Reel 2 | `[DOCUMENTADO — p. 5, 7]` / `[INFERIDO]` |
| Grade 3-4-3 | ~42% | R1/R3 (3 lin.), R2 (4 lin.), marc. `1..10` | Slots sticky / vazios + Stacked Wild | `[DOCUMENTADO — p. 5, 7]` / `[INFERIDO]` |
| Zona `BONUS BET` + Banner | ~14% | Toggle `BONUS BET` + banner verde/ouro | Banner `"Respin when..."` + `Total Win` | `[DOCUMENTADO — p. 5, 7, 8]` / `[INFERIDO]` |
| Telemetria HUD | ~6% | `Wallet`, `Bet`, `Win` | `Wallet`, `Bet`, `Win` | `[DOCUMENTADO — p. 5, 7]` / `[INFERIDO]` |
| Barra Controles | ~22% | Base azul-petróleo (`TURBO`, `-`, `SPIN`, `+`, `AUTO`, `≡`) | Mantida visível no rodapé | `[DOCUMENTADO — p. 5, 7, 10]` / `[INFERIDO]` |

## 3. Adaptação por Dispositivo e Safe Areas
- **Mobile Portrait (19.5:9):** A geometria assimétrica `3-4-3` aproveita o recuo vertical abaixo de `Reel 1` e `Reel 3` para acomodar a placa `"Fortune Snake Feature"` (esq.) e o toggle `BONUS BET` (dir.) sem comprimir a grade `[DOCUMENTADO — p. 5, 8]` / `[INFERIDO]`.
- **Desktop (`MacOS, Windows, HTML5`):** Suporta tecla `<Space>` para iniciar giro e manter giros contínuos ao segurar `[DOCUMENTADO — p. 10]`.
- **Telas Largas (16:9):** Palco `19.5:9` centralizado verticalmente, com extensões laterais ou *pillarbox* em monitores horizontais `[INFERIDO]`.
- **Safe Areas:** Margem superior protege status bar/notch; o degrau inferior do Reel 2 encaixa visualmente com o banner sem sobrepor `BONUS BET` `[DOCUMENTADO — p. 5, 8]` / `[INFERIDO]`.
- **Breakpoints CSS / DPR:** Regras de breakpoint e escala mínima de viewport não constam no PDF `[NÃO DOCUMENTADO]`.
