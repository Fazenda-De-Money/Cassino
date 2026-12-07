# 06 — Acessibilidade e Usabilidade: Fortune Mouse

## 1. Controles, Inputs e Ergonomia
- **Toque / Clique Principal:** Botão `SPIN` centralizado na zona do polegar; toque na área do jogo ou no botão `SPIN` interrompe os cilindros durante o giro `[DOCUMENTADO — p. 9]`.
- **Teclado (Versão PC):** Tecla `<Space>` dispara o giro; pressionar e segurar `<Space>` mantém giros contínuos até soltar `[DOCUMENTADO — p. 9]`.
- **Controles Secundários:** `MINUS` / `PLUS` ajustam aposta; toque em `BET AMOUNT` abre seletor rolável (`Bet Size`, `Bet Level`, `Bet Amount`, `Max Bet`) `[DOCUMENTADO — p. 9]`.
- **Menus de Apoio (`MORE SETTINGS` `≡`):** Dá acesso a `SOUND` (ON/OFF), `PAYTABLE`, `RULES`, `HISTORY` (com filtro por data e paginação) e `CLOSE` (`X`) `[DOCUMENTADO — p. 9]`.

## 2. Controles de Jogo Responsável e Automação (`Auto Spin`)
- **Limites Configuráveis em `Auto Spin`:** Seleção de quantidade de giros + 3 critérios de parada automática `[DOCUMENTADO — p. 9]`:
  1. `Stop Auto Spin if balance decreases by (value specified by player)`
  2. `Stop Auto Spin if balance increases by (value specified by player)`
  3. `Stop Auto Spin if a single win exceeds (value specified by player)`
- **Indicador de Estado:** Botão `STOP` exibe contagem regressiva numérica (ex. `98`) dos giros restantes `[DOCUMENTADO — p. 9]`.
- **Histórico Auditável:** `HISTORY` permite rolar registros anteriores e filtrar por data `[DOCUMENTADO — p. 9]`.

## 3. Contraste, Daltonismo e Acessibilidade Sensorial
- **Separação Semântica de Símbolos:** Cada um dos 7 símbolos possui silhueta bem distinta (rato Wild, medalhão, envelope, saco, fogos, tangerina, amendoim), mitigando dependência exclusiva de cor `[DOCUMENTADO — p. 8]` / `[INFERIDO]`.
- **Legibilidade da Telemetria:** Texto branco sobre pílula escura oferece alto contraste; números das linhas laterais (`1..5`) têm corpo reduzido e fundo escuro `[DOCUMENTADO — p. 5]` / `[INFERIDO]`.
- **Pontos de Atenção:** A transição brusca de raios dourados e moedas no overlay `Super MegaWin` (p. 7) pode exigir opção de redução de movimento em implementações acessíveis `[INFERIDO]`.

## 4. Checklist de Lacunas (Não Documentado)
| Requisito de Acessibilidade | Evidência no PDF | Status |
| :--- | :--- | :--- |
| Controle de Áudio (`SOUND`) | Botão ON/OFF documentado | `[DOCUMENTADO — p. 9]` |
| `prefers-reduced-motion` | Não mencionado no documento | `[NÃO DOCUMENTADO]` |
| Leitores de Tela / ARIA / Foco Tab | Não mencionado no documento | `[NÃO DOCUMENTADO]` |
| Modo Alto Contraste / Daltonismo | Não mencionado no documento | `[NÃO DOCUMENTADO]` |
