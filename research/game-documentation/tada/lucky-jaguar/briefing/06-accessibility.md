# Acessibilidade e Localização — Lucky Jaguar (TaDa Gaming)

## 1. Estratégia de Localização Documentada

| Elemento | Evidência na Fonte | Impacto de UX | Origem |
|---|---|---|---|
| Mercado-alvo | Brasil / LatAm (*"Lucky Jaguar didn't just launch in Brazil - it felt Brazilian"*) | Adaptação cultural de símbolos, ritmo de jogo, eventos e idioma | `[DOCUMENTADO — web]` |
| Idioma de regras e UI | *"idiomatic translation, especially for rules and game guidelines"* | Paytable, termos de bônus e instruções devem evitar tradução literal rígida | `[DOCUMENTADO — web]` |
| Simplicidade cognitiva | *"simple but thrilling gameplay"* / *"simple rules"* | Grade `3x3` reduz barreira de entrada para jogadores iniciantes | `[DOCUMENTADO — web]` / `[INFERIDO]` |
| Contexto da URL | `tadagaming.com/pr-PT/news/content/212` (bandeira BR no header; texto do artigo em inglês) | Suporte multi-idioma visível no seletor de bandeira superior | `[DOCUMENTADO — web]` |

## 2. Contraste, Legibilidade e Componentes da Captura

- **Modal Age-Gate (`WELCOME TO TADA`):** Fundo branco `#FFFFFF` com texto preto e botão laranja `#FF7F00` com texto branco `Let's GO` — visualmente claro, mas recomenda-se validar contraste WCAG AA (`>= 4.5:1`) entre branco e laranja `[DOCUMENTADO — web]` / `[INFERIDO]`.
- **Banner de Cookies:** Texto cinza sobre faixa preta semitransparente (`slice-desktop-01.png`, `slice-mobile-01.png`) mistura-se com o texto preto do artigo ao fundo, gerando baixo contraste e ruído visual `[DOCUMENTADO — web]` / `[INFERIDO]`.
- **Arte `SUPER WIN`:** Tipografia dourada de `SUPER WIN`, `200` e `700.3` utiliza contorno marrom/preto espesso para manter leitura sobre o fundo de moedas e pirâmide `[DOCUMENTADO — web]`.

## 3. Controles, Teclado, Áudio e Lacunas

- **Controles in-game (`Spin`, `Bet`, `Turbo`, `Mute`, `Paytable`):** Não constam na imagem promocional `1920 x 780 px` `[NÃO DOCUMENTADO]`.
- **Teclado, foco visível e `ARIA`:** Sem especificação para o client HTML5 do jogo `[NÃO DOCUMENTADO]`.
- **Áudio e movimento:** Como o artigo destaca *cinematic animations* e *dynamic soundtrack*, o player `CORE_ZERO` deve oferecer controle acessível de mute, `aria-live` para prêmios (incluindo o `+10%` do Jaguar) e suporte a `prefers-reduced-motion` `[DOCUMENTADO — web]` / `[INFERIDO]`.

## 4. Requisitos Recomendados para `CORE_ZERO`

| Área | Ação de Conformidade | Origem |
|---|---|---|
| Interação com o Jaguar | Expor ação equivalente via teclado/botão acessível para não depender apenas de toque direto no personagem | `[DOCUMENTADO — web]` / `[INFERIDO]` |
| Anúncios de vitória | Região `aria-live="polite"` informando prêmio base e acréscimo de `+10%` do Deus Jaguar | `[DOCUMENTADO — web]` / `[INFERIDO]` |
| Contraste de overlays | Manter backdrop opaco/escurecido suficiente em modais para evitar vazamento de texto como no banner de cookies | `[DOCUMENTADO — web]` / `[INFERIDO]` |
