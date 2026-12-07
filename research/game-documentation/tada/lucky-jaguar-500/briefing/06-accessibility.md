# Acessibilidade e Localização — Lucky Jaguar 500 (TaDa Gaming)

## 1. Localização e Formatação Numérica

| Item | Evidência na Fonte | Implicação de UX | Origem |
|---|---|---|---|
| Moeda e faixa de apostas | `Min Bet €0.20`, `Default Bet €0.20`, `Max Bet €100`, `Max Payout €2,000,000` | Suporte a separadores decimais/milhar (`15,005.00`, `0.00`, `400000`) | `[DOCUMENTADO — p. 1]` |
| Idioma observado na UI | Inglês (`Balance`, `WIN`, `Press turbo spin`, `BONUS GAME`, `LOCK & RESPIN!`) | Quantidade total de idiomas/moedas suportados não é listada nesta ficha | `[DOCUMENTADO — p. 1]` / `[NÃO DOCUMENTADO]` |
| Indicador de rede | Ícone de Wi-Fi verde na extremidade direita do HUD | Feedback contínuo de conectividade para prevenir dúvida em falhas de rede móvel | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |

## 2. Contraste, Legibilidade e Daltonismo

- **Barra HUD inferior:** Textos brancos (`15,005.00`, `100`, `0.00`) e rótulos âmbar (`Balance`, `WIN`) sobre fundo preto semitransparente oferecem alto contraste visual `[DOCUMENTADO — p. 1]`.
- **Microtextos (`Press turbo spin`, `v_1790_55`, `Transaction ...`):** Tamanho muito reduzido nos screenshots; em mobile real devem respeitar mínimo legível (`>= 10–11px` em telemetria secundária e `>= 12px` em dicas de ação) `[DOCUMENTADO — p. 1]` / `[INFERIDO]`.
- **Números sobre os símbolos (`400000`, `x500`, `150000`):** Tipografia espessa com contorno preto forte mantém legibilidade sobre a arte colorida dos cilindros `[DOCUMENTADO — p. 1]`.
- **Diferenciação do `Super Wild`:** Combina silhueta escura (jaguar negro vs jaguares dourados regulares) com o rótulo explícito `x500`, evitando dependência exclusiva de cor `[DOCUMENTADO — p. 1]`.

## 3. Controles, Teclado, Áudio e Lacunas

- **Alvos táteis (`>= 44x44px`):** Todos os controles principais (`Spin`, `Turbo`, `Auto`, `Bet -/+`, `Settings`, `EX ?`, `<`) aparecem bem espaçados na captura, mas suas dimensões exatas em `px` não constam no PDF `[DOCUMENTADO — p. 1]` / `[NÃO DOCUMENTADO]`.
- **Teclado, foco visível e `ARIA`:** Não há especificação de atalhos (ex.: `Space` para Spin) nem atributos de acessibilidade para leitores de tela `[NÃO DOCUMENTADO]`.
- **Áudio e feedback alternativo:** Sem menção a controles de volume/mute ou legendas visuais para efeitos sonoros `[NÃO DOCUMENTADO]`.

## 4. Matriz de Ações de Acessibilidade (`CORE_ZERO`)

| Área | Requisito Recomendado | Origem |
|---|---|---|
| Controles icônicos | `aria-label` claro em `<`, `Settings`, `Turbo`, `Autoplay`, `EX ?` e `Spin` | `[INFERIDO]` |
| Anúncios dinâmicos | `aria-live="polite"` para variações de `WIN`, ativação de `Super Wild` (`x500`) e símbolo sorteado no `Lock & Respin` | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
| Foco e navegação | Ordem lógica de `Tab` da esquerda para a direita na barra inferior + foco visível de alto contraste | `[INFERIDO]` |
| Movimento reduzido | Atenuação do clarão dourado na mão do Jaguar e transições diretas no overlay de bônus | `[INFERIDO]` |
