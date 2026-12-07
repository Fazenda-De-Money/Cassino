# Especificação de Animação — Lucky Jaguar (TaDa Gaming)

A página oficial descreve o perfil audiovisual e exibe um quadro estático de `SUPER WIN`, sem fornecer tabela numérica de FPS, tempos em ms ou curvas de easing `[NÃO DOCUMENTADO]`.

## 1. Comportamentos Animados Documentados e Inferidos

| Evento / Elemento | Evidência na Fonte | Comportamento Esperado | Origem |
|---|---|---|---|
| Experiência audiovisual geral | Texto: *"cinematic animations and a dynamic soundtrack"* | Transições fluidas na grade `3x3`, efeitos de moedas e sincronização sonora | `[DOCUMENTADO — web]` / `[INFERIDO]` |
| Deus Jaguar interativo (`+10%`) | Texto: *"interactive jaguar god... add an extra 10% bonus win"* | Animação de reação do Jaguar à direita (pulso no orbe roxo/dourado) ao conceder bônus de `+10%` | `[DOCUMENTADO — web]` / `[INFERIDO]` |
| Celebração `SUPER WIN` | Arte `slice-desktop-02.png` (`SUPER WIN`, `200` → `700.3`, pirâmide iluminada, moedas) | Roll-up numérico progressivo, chuva de moedas em arco e brilho na pirâmide central | `[DOCUMENTADO — web]` / `[INFERIDO]` |
| Otimização mobile-first | Texto: *"reduce game size and loading times... without impacting game responsiveness"* | Spritesheets leves / `.webp` mantendo resposta imediata em aparelhos *low/mid-range* | `[DOCUMENTADO — web]` / `[INFERIDO]` |

## 2. Parâmetros Técnicos e Referências Cruzadas

| Parâmetro | Estado na Fonte | Origem |
|---|---|---|
| Duração de spin normal, turbo e roll-up | Não informada no artigo web | `[NÃO DOCUMENTADO]` |
| Gatilho e hitbox de interatividade do Jaguar | Interatividade citada em texto; protocolo visual de toque não detalhado | `[DOCUMENTADO — web]` / `[NÃO DOCUMENTADO]` |
| Sequência `Lucky Jaguar 2` (distinção) | Citada ao fim do texto com `10,000x`, `Gold Jaguar Wild` e `Lock & Respin` (não atribuir ao original sem fonte própria) | `[DOCUMENTADO — web]` |

## 3. Máquina de Estados de Animação (`CORE_ZERO`)

1. **`IDLE`:** Selva com névoa suave; Deus Jaguar em respiração leve sustentando o orbe roxo/dourado `[INFERIDO]`.
2. **`SPINNING`:** Giro dos 3 cilindros da grade `3x3` com resposta tátil imediata em dispositivos de entrada `[DOCUMENTADO — web]` / `[INFERIDO]`.
3. **`JAGUAR_BONUS_10PCT`:** Reação interativa do Deus Jaguar à direita aplicando `+10% extra bonus win` sobre o prêmio `[DOCUMENTADO — web]` / `[INFERIDO]`.
4. **`SUPER_WIN_CELEBRATION`:** Exibição da pirâmide iluminada, título `SUPER WIN` e roll-up de `200` até `700.3` com dispersão de moedas `[DOCUMENTADO — web]` / `[INFERIDO]`.

## 4. Diretrizes de Desempenho em `CORE_ZERO`

- **Orçamento de GPU em aparelhos de entrada:** Como o caso de estudo enfatiza execução suave em smartphones *low/mid-range* e conexões lentas, animar exclusivamente `transform` e `opacity`, limitando contagem simultânea de partículas na celebração `SUPER WIN` `[DOCUMENTADO — web]` / `[INFERIDO]`.
- **Redução de movimento:** Sob `prefers-reduced-motion: reduce`, eliminar dispersão contínua de moedas e apresentar o valor final diretamente via fade curto `[INFERIDO]`.
