# 06 — Acessibilidade e Usabilidade: Fortune Snake

## 1. Controles, Inputs e Ergonomia
- **Toque / Clique Principal:** Botão `SPIN` centralizado na base; toque no botão ou na área do jogo durante o giro interrompe os cilindros `[DOCUMENTADO — p. 10]`.
- **Atalho de Teclado (PC):** `<Space>` inicia o giro na aposta atual; segurar `<Space>` executa giros contínuos até soltar `[DOCUMENTADO — p. 10]`.
- **Toggle `BONUS BET`:** Botão dedicado de fácil alcance acima do canto direito do banner, alternando aposta `1.5x` com feedback visual verde `ON` e tooltip explicativo (`"Double the chance..."`) `[DOCUMENTADO — p. 8]`.
- **Ajuste de Aposta e Menu (`≡`):** `MINUS`/`PLUS`, seletor `BET AMOUNT` (`Bet Size`, `Bet Level`, `Bet Amount`, `Max Bet`), e menu com `SOUND`, `PAYTABLE`, `RULES`, `HISTORY`, `CLOSE` `[DOCUMENTADO — p. 10]`.

## 2. Controles de Automação (`Auto Spin`)
- **Proteções Configuráveis:** Seleção de número de giros + 3 condições automáticas de parada `[DOCUMENTADO — p. 10]`:
  1. `Stop Auto Spin if balance decreases by (value specified by player)`
  2. `Stop Auto Spin if balance increases by (value specified by player)`
  3. `Stop Auto Spin if a single win exceeds (value specified by player)`
- **Indicador de Contagem:** Botão `STOP` exibe contagem numérica restante (ex. `98`) `[DOCUMENTADO — p. 10]`.
- **Histórico:** `HISTORY` permite rolar registros anteriores e filtrar por data `[DOCUMENTADO — p. 10]`.

## 3. Contraste, Daltonismo e Acessibilidade Sensorial
- **Símbolos e Grade 3-4-3:** Os 7 símbolos possuem silhuetas distintas (cobra Wild, lingote, corrente `$`, envelope, microfone, moedas, fogos) `[DOCUMENTADO — p. 9]` / `[INFERIDO]`.
- **Banner Visual de Feature:** A mensagem `"Respin when [ícone símbolo] or [ícone Wild] appear!"` mostra diretamente os ícones gráficos alvo no texto, reduzindo carga cognitiva `[DOCUMENTADO — p. 3, 7]`.
- **Pontos de Atenção:** Os 10 números laterais (`2,3,1,6,7,4,5,10,8,9`) são densos e de fonte pequena sobre fundo vinho; o contraste verde/dourado do `BONUS BET` requer validação WCAG em telas pequenas `[DOCUMENTADO — p. 5, 8]` / `[INFERIDO]`.

## 4. Checklist de Lacunas (Não Documentado)
| Requisito de Acessibilidade | Evidência no PDF | Status |
| :--- | :--- | :--- |
| Controle de Áudio (`SOUND`) | Botão ON/OFF documentado | `[DOCUMENTADO — p. 10]` |
| `prefers-reduced-motion` | Não mencionado no documento | `[NÃO DOCUMENTADO]` |
| Leitores de Tela / ARIA / Foco Tab | Não mencionado no documento | `[NÃO DOCUMENTADO]` |
| Modo Alto Contraste / Daltonismo | Não mencionado no documento | `[NÃO DOCUMENTADO]` |
