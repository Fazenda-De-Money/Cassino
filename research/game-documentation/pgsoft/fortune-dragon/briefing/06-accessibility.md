# 06 — Acessibilidade e Usabilidade: Fortune Dragon

## 1. Controles, Inputs e Ergonomia
- **Ação Principal:** Botão `SPIN` centralizado em zona de alcance do polegar; toque na área do jogo ou em `SPIN` interrompe o giro dos cilindros `[DOCUMENTADO — p. 11]`.
- **Atalho de Teclado (PC):** `<Space>` inicia o giro; pressionar e segurar `<Space>` dispara giros contínuos até soltar `[DOCUMENTADO — p. 11]`.
- **Controle Adicional `SURE WIN`:** Botão dedicado à direita da zona inferior da grade que alterna `OFF`/`ON` com feedback imediato de valor (`5x` aposta, ex. `250.00 → 1,250.00`) `[DOCUMENTADO — p. 8]`.
- **Ajuste de Aposta e Menu (`≡`):** `MINUS`/`PLUS`, seletor rolável em `BET AMOUNT` (`Bet Size`, `Bet Level`, `Bet Amount`, `Max Bet`), e submenu com `SOUND`, `PAYTABLE`, `RULES`, `HISTORY`, `CLOSE` `[DOCUMENTADO — p. 11]`.

## 2. Controles de Automação (`Auto Spin`)
- **Regras de Parada Configuráveis:** Seleção de número de giros + 3 limites de proteção `[DOCUMENTADO — p. 11]`:
  1. `Stop Auto Spin if balance decreases by (value specified by player)`
  2. `Stop Auto Spin if balance increases by (value specified by player)`
  3. `Stop Auto Spin if a single win exceeds (value specified by player)`
- **Estado `STOP`:** Substitui o `SPIN` com contador numérico regressivo visível (ex. `98`) `[DOCUMENTADO — p. 11]`.
- **Proteção de Teto:** Modal explícito com botão `OK` interrompe o fluxo quando o limite máximo de `2500x` é atingido `[DOCUMENTADO — p. 9]`.

## 3. Contraste, Daltonismo e Acessibilidade Sensorial
- **Distinção de Símbolos:** Os 7 símbolos combinam cores distintas (dourado, vermelho, azul, roxo, bronze) com formas geométricas icônicas (dragão, lingote, envelope, lanterna, fogo, nó, moeda) `[DOCUMENTADO — p. 10]` / `[INFERIDO]`.
- **Contraste em Zonas Neon:** A esfera do Multiplier Reel (`x2`/`x5`/`x10`) e o badge `SURE WIN` (`ON` verde vs `OFF` roxo) usam contorno e texto explícito, não dependendo apenas de cor `[DOCUMENTADO — p. 6, 8]` / `[INFERIDO]`.
- **Atenção a Pontos Críticos:** Marcadores numéricos laterais (`1..5`) possuem contraste reduzido (lilás sobre roxo translúcido) `[DOCUMENTADO — p. 6]` / `[INFERIDO]`.

## 4. Checklist de Lacunas (Não Documentado)
| Requisito de Acessibilidade | Evidência no PDF | Status |
| :--- | :--- | :--- |
| Controle de Áudio (`SOUND`) | Botão ON/OFF documentado | `[DOCUMENTADO — p. 11]` |
| `prefers-reduced-motion` | Não mencionado no documento | `[NÃO DOCUMENTADO]` |
| Leitores de Tela / ARIA / Foco Tab | Não mencionado no documento | `[NÃO DOCUMENTADO]` |
| Modo Alto Contraste / Daltonismo | Não mencionado no documento | `[NÃO DOCUMENTADO]` |
