# Layout Responsivo — Lucky Jaguar 500 (TaDa Gaming)

- **Suporte declarado:** `Technology: HTML 5`, `Devices: All` `[DOCUMENTADO — p. 1]`.
- **Capturas disponíveis:** Dois screenshots horizontais (~`16:9`) exibindo integralmente o palco e a barra HUD inferior `[DOCUMENTADO — p. 1]`.
- **Capturas em portrait mobile:** Ausentes na ficha técnica `[NÃO DOCUMENTADO]`.

## 1. Geometria do Palco Landscape Documentado

Nos dois screenshots da página 1, a composição segue divisão horizontal bem definida `[DOCUMENTADO — p. 1]`:
- **Topo esquerdo:** Botão circular `<` (voltar) fora da moldura.
- **Esquerda-centro (~60% da largura):** Moldura de pedra `3x3` com logo `LUCKY JAGUAR 500` no coroamento e faixa de 4 blocos multiplicadores logo abaixo do logo.
- **Canto inferior esquerdo do palco:** Botão `EX ?` acima da barra HUD.
- **Terço direito (~35% da largura):** Deus Jaguar em pé ao lado da grade, com baú de gemas roxas na base.
- **Base fixa (100% da largura):** Barra HUD escura em 2 níveis (controles principais + linha de auditoria `v_1790_55` / `Transaction ID`).

## 2. Adaptação por Breakpoint

| Viewport | Organização do Palco | Adaptação de HUD | Origem |
|---|---|---|---|
| Desktop / Mobile Landscape (`~16:9`) | Grade `3x3` à esquerda-centro + Jaguar à direita | Barra horizontal única na base (`Settings`, `LV 2 Balance`, `Bet`, `WIN`, `Turbo`, `Auto`, `Spin`, `WiFi`) | `[DOCUMENTADO — p. 1]` |
| Tablet (`768px – 1023px`) | Escala proporcional preservando relação lateral grade/Jaguar | Espaçamento flexível entre blocos `Balance`/`Bet`/`WIN` na barra inferior | `[INFERIDO]` |
| Mobile Portrait (`360px – 430px`) | Empilhamento vertical: Jaguar reduzido acima da grade `3x3` | Barra inferior compactada em 2 linhas com `Spin` centralizado abaixo da grade e `EX ?` junto à moldura | `[INFERIDO]` / `[NÃO DOCUMENTADO]` |

## 3. Zonas Seguras, Ergonomia e QA

1. **Reserva para rodapé de auditoria:** As informações `v_1790_55` e `Transaction 19637-552520-05030664` ficam abaixo dos controles principais; em iOS/Android com barra de gestos inferior, aplicar `padding-bottom: env(safe-area-inset-bottom)` para evitar corte `[DOCUMENTADO — p. 1]` / `[INFERIDO]`.
2. **Rótulo contextual `Press turbo spin`:** Posicionado imediatamente abaixo do ícone de raio sem alterar a altura total da barra HUD `[DOCUMENTADO — p. 1]`.
3. **Desobstrução do personagem e grade:** O botão `Spin` (`TaDa`) alinha-se na base direita abaixo do baú, deixando rosto, cocar e orbe/palma do Jaguar 100% visíveis `[DOCUMENTADO — p. 1]`.

## 4. Checklist de Validação Responsiva (`CORE_ZERO`)

| Critério | Meta de QA | Origem |
|---|---|---|
| Integridade da barra HUD | Todos os 8 grupos de controle visíveis sem sobreposição de texto em `360px`..`1440px` | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
| Visibilidade do overlay `LOCK & RESPIN!` | Card central e título `BONUS GAME` contidos dentro da moldura sem cortar o rosto do símbolo | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
| Telemetria sem clipping | `v_1790_55` e `Transaction ID` preservados acima da barra de gestos do sistema | `[DOCUMENTADO — p. 1]` / `[INFERIDO]` |
