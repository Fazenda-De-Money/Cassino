# Acessibilidade e Ergonomia — Fortune Tiger (`pgsoft/fortune-tiger`)

> **Escopo:** Análise baseada nos controles documentados (`p. 9`) e capturas visuais (`p. 5–8`), contrastada com requisitos de acessibilidade aplicáveis a protótipos CORE_ZERO (`LOCAL_ONLY = TRUE`).

## 1. Controles e Modos de Interação Documentados (`p. 9`)
- **Toque / Ponteiro:** `[DOCUMENTADO — p. 9]` Todos os controles operam por toque simples (`Tap`): `SPIN`, `STOP`, `MINUS`, `PLUS`, `TURBO SPIN`, `AUTO SPIN`, `WALLET BALANCE`, `BET AMOUNT`, `WIN AMOUNT`, `SOUND`, `PAYTABLE`, `RULES`, `HISTORY`, `MORE SETTINGS`, `CLOSE`.
- **Parada rápida:** `[DOCUMENTADO — p. 9]` Tocar tanto no botão `SPIN` quanto em qualquer ponto da área de jogo para os cilindros durante o giro (facilita alvo motor amplo `[INFERIDO]`).
- **Teclado (PC):** `[DOCUMENTADO — p. 9]` Suporte documentado apenas para a tecla `<Space>` (toque simples ou segurar para girar). Demais teclas (`Tab`, `Enter`, `Escape`, setas para navegação em menus) não são documentadas no PDF `[NÃO DOCUMENTADO]`.

## 2. Contraste, Cor e Independência Sensorial
- **Cartões de Paytable e Regras (`p. 8`):** `[DOCUMENTADO — p. 8]` Texto branco sobre fundo grafite escuro oferece alto contraste de leitura `[INFERIDO]`; valores em dourado sobre grafite mantêm legibilidade clara.
- **HUD Inferior (`p. 5, p. 6, p. 7`):** `[DOCUMENTADO — p. 5]` Números brancos sobre tarja vermelha muito escura mantêm bom contraste; contudo, rótulos secundários dentro de `TURBO` / `AUTO` e números das linhas `1..5` nas colunas vermelhas laterais são pequenos e com contraste moderado `[INFERIDO]`.
- **Diferenciação de estado:** `[DOCUMENTADO — p. 5, p. 6, p. 9]`
  - `SPIN` (orbe verde com setas) vs `STOP` em Auto Spin (quadrado com contador numérico `98` — diferenciação por forma e texto, não apenas cor).
  - Durante a Feature, células vazias escurecem enquanto símbolos ativos ganham brilho dourado (`p. 6`).
- **Áudio:** `[DOCUMENTADO — p. 9]` Existe controle dedicado `SOUND` (ON/OFF) no menu adicional, sem controle separado de música vs SFX ou legendas visuais documentadas `[NÃO DOCUMENTADO]`.

## 3. Riscos e Lacunas Observadas `[INFERIDO]` / `[NÃO DOCUMENTADO]`
| Critério | Situação na Fonte Oficial | Recomendação para Protótipo CORE_ZERO |
|---|---|---|
| Leitor de tela / ARIA | `[NÃO DOCUMENTADO]` Canvas gráfico sem especificação ARIA | Expor estado do grid `3x3`, linhas e saldo via região `aria-live="polite"` |
| Navegação por teclado | Apenas `<Space>` para `SPIN` `[DOCUMENTADO — p. 9]` | Garantir foco visível (`Tab`), `Enter`/`Space` e `Esc` em modais |
| Movimento intenso (`VFX`) | Brilhos radiais, respins contínuos, chuva de moedas `[DOCUMENTADO — p. 6, 7]` | Suportar `prefers-reduced-motion: reduce` desativando flashes |
| Controles de `Auto Spin` / `Bet` | Documentados no jogo oficial `[DOCUMENTADO — p. 9]` | No CORE_ZERO (`14D`), manter apenas controles simples sem autoplay/dinheiro real |
| Alvos táteis (`< 44px`) | Botão `≡` na extremidade direita é visualmente estreito `[INFERIDO — p. 5]` | Garantir hitbox mínima `44x44px` em todo botão secundário |
| Linguagem numérica | Valores em formato monetário (`EUR €0.25–€250`) `[DOCUMENTADO — p. 4]` | Usar créditos sintéticos/neutros sem moeda real no player CORE_ZERO |
