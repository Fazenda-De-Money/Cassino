# 06 — Acessibilidade e Usabilidade: Gates of Olympus™

## 1. Análise de Contraste e Legibilidade Visual
- **Página hospedeira:** Texto branco (`#ffffff` aprox.) sobre fundo roxo-ameixa escuro (`#16041c` aprox.) entrega alto contraste para título, narrativa, marcadores `O que esperar:` e `RTP: 96.50%` `[DOCUMENTADO — web]`, `[INFERIDO]` quanto aos hex exatos.
- **Modal Age-Gate `18+`:**
  - Cabeçalho laranja vibrante (`#ff800e` aprox.) com texto branco grande em negrito `[DOCUMENTADO — web]`.
  - Corpo branco com texto escuro de alta legibilidade (`Confirme que você se enquadra nos requisitos de idade legal para continuar`) `[DOCUMENTADO — web]`.
  - Botão primário em pílula laranja com texto branco (`Sim, tenho 18 anos ou mais anos`) e ação secundária em texto laranja sobre branco (`Nao, voltar a trás`) `[DOCUMENTADO — web]`.
  - *Alerta WCAG:* Texto branco sobre laranja `#ff800e` e texto laranja sobre branco tendem a ficar abaixo de `4.5:1` em tamanho normal, exigindo tom mais escuro caso replicado em UI `[INFERIDO]`.
- **Cena interna do jogo (splash):** Células azul-índigo escuras oferecem boa separação para gemas e coroa dourada, mas o scrim escuro do age-gate atenua a legibilidade até confirmação etária `[DOCUMENTADO — web]`.

## 2. Evidências de Acessibilidade no DOM e Lacunas no Canvas
| Critério | Evidência Observada na Captura | Classificação |
| :--- | :--- | :--- |
| Alcance por teclado ao embed | `<iframe id="iframe" tabindex="0" ...>` permite foco via `Tab` | `[DOCUMENTADO — web]` (`rendered.html`) |
| Atributos ARIA na camada web | Acordeões CookieYes possuem `aria-expanded`, `aria-controls` e `aria-label` | `[DOCUMENTADO — web]` (`rendered.html`) |
| Controles externos nativos | `Voltar para Jogos` e `Ecrã Inteiro` implementados como links HTML fora do canvas | `[DOCUMENTADO — web]` |
| Ordem de foco dentro do jogo | Navegação por `Tab` entre `↻`, `DON'T SHOW NEXT TIME` e HUD ativo | `[NÃO DOCUMENTADO]` |
| Leitores de tela / `aria-live` | Anúncio falado de vitórias, cascatas, saldo e multiplicadores no gameplay | `[NÃO DOCUMENTADO]` |
| Preferência `prefers-reduced-motion` | Redução de raios, tremores e quedas rápidas de gemas | `[NÃO DOCUMENTADO]` |
| Legendas / feedback visual de áudio | Indicadores visuais equivalentes a efeitos sonoros críticos | `[NÃO DOCUMENTADO]` |

## 3. Carga Cognitiva, Daltonismo e Sobreposições
- **Grade densa (`6×5` = 30 células):** Exige diferenciação por silhueta além da cor; na amostra visível, há formas distintas entre losango (azul), triângulo para cima (verde), triângulo invertido (roxo) e coroa `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Texto em português europeu vs brasileiro:** A captura de `Gates of Olympus` está em `/pt/` (`Ecrã Inteiro`, `bónus`, `rodadas grátis`, `Nao, voltar a trás` sem til), devendo respeitar localização pt-BR quando exibida na suíte `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Sobreposição flutuante mobile:** Em `390px` (`slice-mobile-01`), o botão laranja do CookieYes na borda esquerda toca o início do bloco de texto, gerando risco de oclusão parcial `[DOCUMENTADO — web]`.
- **Foco de atenção na splash:** A combinação de botão `↻`, badge `MEDIUM VOLATILITY` e checkbox `DON'T SHOW NEXT TIME` à direita mantém a ação primária evidente sem poluir a grade `[DOCUMENTADO — web]`.
- **Barra de navegação superior em desktop:** Apresenta `6` links principais mais dropdown de `22` idiomas; o contraste do estado inativo atrás do scrim é reduzido durante o modal `18+` `[DOCUMENTADO — web]`.

## 4. Checklist Mínimo de Acessibilidade para CORE_ZERO
- Garantir razão de contraste >= `4.5:1` em todos os botões de ação, rótulos de saldo/aposta e avisos etários `[INFERIDO]`.
- Manter formas geométricas únicas e contorno nítido em todos os símbolos da matriz `6×5` para independência cromática `[INFERIDO]`.
- Disponibilizar região `aria-live="polite"` para anunciar resultado da rodada, cascatas e multiplicadores acumulados `[INFERIDO]`.
- Prover controle explícito de áudio (mudo em 1 toque), atalho `Space`/`Enter` para girar e suporte nativo a `prefers-reduced-motion` `[INFERIDO]`.
- Garantir alvos táteis >= `44×44px` em mobile sem elementos flutuantes colidindo com texto ou grade `[INFERIDO]`.
- Incluir trap de foco (`FocusTrap`) e tecla `Esc` para fechar modais de regras/idade sem perder retorno de foco ao acionador `[INFERIDO]`.
- Evitar uso exclusivo de flashes rápidos para sinalizar vitórias ou entrada em bônus (risco de fotossensibilidade) `[INFERIDO]`.
- Oferecer painel de ajuda textual legível (paytable e regras `8–30` iguais) com zoom nativo até `200%` sem corte de texto `[INFERIDO]`.
- Exibir indicador persistente de modo demo (`REAL_MONEY_ENABLED = false`) em linguagem simples e alto contraste `[INFERIDO]`.
- Garantir que o botão secundário do modal etário (`Nao, voltar a trás`) possua sublinhado ou borda visível além da cor laranja para sinalizar interatividade `[INFERIDO]`.
- Validar que o ícone flutuante de privacidade/cookies nunca intercepte cliques destinados aos botões `Voltar para Jogos` ou `SPIN` em telas de `390px` `[INFERIDO]`.
- Documentar rótulos curtos e sem abreviações obscuras para `RTP: 96.50%`, aposta atual e multiplicador acumulado `[DOCUMENTADO — web]`, `[INFERIDO]`.
- Permitir pausa de animações ambientes (chamas dos braseiros, flutuação e raios de Zeus) por preferência de usuário `[INFERIDO]`.
- Garantir ordem lógica de leitura para leitores de tela: título do jogo → painel de saldo/aposta → matriz `6×5` → controles de giro → regras `[INFERIDO]`.
- Fornecer mensagens de erro/estado amigáveis e sem jargão técnico caso o carregamento offline de um recurso falhe `[INFERIDO]`.
- Verificar legibilidade de números nos multiplicadores (`2x`–`500x`) com contorno escuro espesso sobre orbes brilhantes `[INFERIDO]`.
- Garantir que o checkbox `DON'T SHOW NEXT TIME` (observado na splash) possua área clicável expandida junto ao rótulo quando reproduzido `[DOCUMENTADO — web]`, `[INFERIDO]`.
- Permitir ajuste ou desativação independente entre trilha sonora ambiente e efeitos sonoros de vitória/trovão `[INFERIDO]`.
- Preservar texto alternativo (`alt`) descritivo em ícones de navegação e bandeiras de idioma fora do canvas `[DOCUMENTADO — web]`, `[INFERIDO]`.
- Evitar temporizadores automáticos curtos no fechamento de alertas ou resultados de rodada para respeitar usuários com leitura lenta `[INFERIDO]`.
- Validar navegação completa por leitor de tela nas telas de regras, confirmação `18+` e troca de aposta antes de congelar a build `[INFERIDO]`.
