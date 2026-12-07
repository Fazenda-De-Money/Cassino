# 06 — Acessibilidade: Mahjong Ways 2 (`pgsoft/mahjong-ways-2`)

## 1. Controles e Operação Motora
- **Toque e clique**: Botões amplos e espaçados no deck inferior (`SPIN` turquesa central, `TURBO`, `-`, `+`, `AUTO`, `≡`) `[DOCUMENTADO — pp. 5, 10]`.
- **Alvo ampliado de parada**: Tocar no botão `SPIN` ou em qualquer ponto da área dos rolos para o giro ativo `[DOCUMENTADO — p. 10]`.
- **Teclado (PC)**: `<Space>` inicia o giro e manter pressionado realiza giros contínuos até soltar `[DOCUMENTADO — p. 10]`.
- **Navegação por teclado dentro de menus (`Tab`, `Esc`, setas)**: `[NÃO DOCUMENTADO]`.

## 2. Legibilidade Visual e Contraste
| Aspecto | Análise Baseada nas Imagens Oficiais | Origem |
|---|---|---|
| **Diferenciação de peças (11 símbolos)** | Ideogramas (`發`, `中`, `白板`, `八萬`) e padrões geométricos (`2/3/5 Círculos`, `2/5 Bambus`) mantêm traços claros sobre fundo marfim; `3 Círculos` diferencia-se de `2` e `5` por arranjo triangular e ponto vermelho central | `[DOCUMENTADO — p. 9]`, `[INFERIDO]` |
| **Cilindro 3 dourado nos Free Spins** | Contraste nítido entre coluna central amarelo-ouro brilhante e colunas adjacentes brancas/marfim facilita percepção da vantagem mecânica mesmo sem cor | `[DOCUMENTADO — pp. 3, 8]`, `[INFERIDO]` |
| **Mudança de estado Base -> Free Spins** | Troca global de paleta (coral/marrom -> esmeralda/turquesa) + barra `x2 x4 x6 x10` comunica claramente o estado de bônus | `[DOCUMENTADO — pp. 3, 5, 8]`, `[INFERIDO]` |
| **Foco em combinações** | Peças perdedoras escurecem fortemente enquanto as pagantes brilham, reduzindo carga cognitiva durante cascatas rápidas | `[DOCUMENTADO — pp. 6, 7]`, `[INFERIDO]` |
| **Micro-header e placa Ways** | Texto `2000 WAYS` em branco sobre coral claro (`p. 5`) tem contraste reduzido em comparação aos valores do HUD inferior | `[DOCUMENTADO — p. 5]`, `[INFERIDO]` |

## 3. Movimento, Áudio e Carga Cognitiva
- **Redução de movimento (`prefers-reduced-motion`)**: `[NÃO DOCUMENTADO]`. Raios intensos do `SUPER MEGA WIN` e partículas de transformação requerem controle de redução de movimento em implementações próprias `[INFERIDO — observado nas pp. 6, 8]`.
- **Áudio**: Toggle `SOUND` (`ON/OFF`) no menu `[DOCUMENTADO — p. 10]`. Separação de canais BGM/SFX ou legendas visuais `[NÃO DOCUMENTADO]`.
- **Feedback visual redundante**: Multiplicadores, ganhos por rodada e giros grátis restantes possuem representação numérica clara sem depender de pistas sonoras `[DOCUMENTADO — pp. 3, 7, 8]`, `[INFERIDO]`.

## 4. Salvaguardas e Lacunas
- **Jogo responsável (`Auto Spin`)**: Paradas automáticas configuráveis por diminuição de saldo, aumento de saldo e ganho único máximo `[DOCUMENTADO — p. 10]`.
- **Leitores de tela / ARIA / Alto contraste**: `[NÃO DOCUMENTADO]` (interface em canvas HTML5 sem árvore semântica descrita no PDF).
- **Tamanho mínimo de alvos em px (`44px`)**: `[NÃO DOCUMENTADO]` em medidas absolutas; ícone `≡` no canto direito possui menor área de toque que os controles principais `[INFERIDO — observado na p. 5]`.
