# Layout Responsivo — Fortune Gems 2 (TaDa Gaming)

- **Suporte declarado:** `Technology: HTML5` e `Devices: All devices` `[DOCUMENTADO — p. 1]`.
- **Proporção da página de referência:** `540 x 780 pts` (`900 x 1300 px`, retrato) `[DOCUMENTADO — p. 1]`.
- **Proporção dos thumbnails de gameplay:** Paisagem horizontal (~`16:9` proporcionais na metade direita do banner) `[DOCUMENTADO — p. 1]` / `[INFERIDO]`.

## 1. Breakpoints e Adaptação de Palco

A fonte de 1 página não traz capturas separadas de portrait mobile vs desktop `[NÃO DOCUMENTADO]`. A matriz abaixo organiza o que está documentado e os requisitos de adaptação da grade `3+1`:

| Viewport | Geometria de Grade | Adaptação Esperada | Origem |
|---|---|---|---|
| Desktop / Landscape (`>= 1024px`) | `3x3 + 1` horizontal lado a lado | Cenário amplo do templo nas laterais; `Lucky Wheel` sobreposta ao `3x3` mantendo o 4º cilindro legível à direita | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
| Tablet (`768px – 1023px`) | `3x3 + 1` centralizado | Redução progressiva das margens do templo, preservando largura proporcional do 4º cilindro `WIN MULTIPLIER` | `[INFERIDO]` |
| Mobile Portrait (`360px – 430px`) | `3x3 + 1` em faixa total + HUD inferior | Moldura ocupa ~92–96% da largura; topo/rodapé absorvem logo e controles sem achatar a 4ª coluna | `[INFERIDO]` |
| Mobile Landscape | `3x3 + 1` compacto | Controles laterais ou barra inferior fina para maximizar altura vertical dos 3+1 cilindros | `[NÃO DOCUMENTADO]` |

## 2. Áreas Seguras e Proporção `3+1`

1. **Preservação do 4º cilindro (`WIN MULTIPLIER`):** A grade tem **4 colunas visuais** (3 principais + 1 coluna direita para tokens `5x`/`15x`/`WHEEL`). Em mobile portrait (`360px`), o escalonamento uniforme deve garantir largura suficiente para que a palavra `WHEEL` e números de 2 dígitos (`10x`, `15x`) permaneçam nítidos `[DOCUMENTADO — p. 1]` / `[INFERIDO]`.
2. **Enquadramento da `Lucky Wheel`:** No thumbnail inferior, a roda sobrepõe a porção esquerda/central do `3x3`, deixando visível o 4º cilindro à direita `[DOCUMENTADO — p. 1]`. Em telas estreitas, garantir margem de respiro para o anel externo (`2X`..`15X`) não tocar as bordas do viewport `[INFERIDO]`.
3. **Barra de controle (HUD):** Ausente nos thumbnails da página 1; dimensões, ordem e posicionamento de botões (`Spin`, `Bet`, `Turbo`, `Auto`) são `[NÃO DOCUMENTADO]`.

## 3. Restrições de Multi-Mercado e Safe Areas

- **21 idiomas e 50+ moedas:** Valores monetários (`0.1 EUR` a `100 EUR` e equivalentes com múltiplos dígitos em outras moedas) exigem campos flexíveis com `tabular-nums` e ajuste automático de fonte em barras estreitas `[DOCUMENTADO — p. 1]` / `[INFERIDO]`.
- **Safe areas mobile:** Reservar `env(safe-area-inset-top)` e `env(safe-area-inset-bottom)` no container HTML5 para não cortar o cabeçalho `WIN MULTIPLIER` ou a futura barra de controle `[INFERIDO]`.
- **Prevenção de overflow horizontal:** A combinação `3+1` + bordas da moldura de templo deve usar `aspect-ratio` travado em container responsivo (`max-width: 100%`) para não gerar scroll horizontal em `360px` `[INFERIDO]`.

## 4. Checklist de Validação Responsiva (`CORE_ZERO`)

| Critério | Meta de QA | Origem |
|---|---|---|
| Legibilidade `WIN MULTIPLIER` | Texto do cabeçalho e tokens `5x`/`10x`/`15x`/`WHEEL` legíveis em `360px` | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
| Integridade da `Lucky Wheel` | Anel externo (`2X`..`15X`) e cubo central sem clipping em `390x844` e `1440x900` | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
| Contenção do cenário | Templo Khmer preenche `100%` do palco sem faixas pretas laterais (`letterboxing`) | `[INFERIDO]` |
