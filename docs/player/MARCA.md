# MARCA.md — CORE_ZERO Player Experimental

> Contexto estratégico do Design System do Player Frontend (`apps/player`). Especificação visual em [DESIGN.md](./DESIGN.md).

## Registro
Produto (painel de instrumentação experimental, consulta de carteira FCRED e estúdio de simulação matemática). Zero linguagem promocional ou de marca esportiva/cassino tradicional.

## Usuários
- Primário: Participante sintético e avaliador técnico testando transparência matemática, saldo FCRED e controles de segurança em ambiente local.
- Secundário: Revisor de QA/segurança verificando conformidade de acessibilidade, fluxo PAM e integridade de APIs.

## Propósito
Exibir modelos matemáticos, métricas estatísticas e saldo experimental FCRED com clareza clínica e controle transparente de conta.

## Personalidade
Calmo, clínico, transparente, previsível, não manipulativo.

## Referências
- [Linear](https://linear.app) — densidade sóbria da barra lateral e hierarquia neutra em tema escuro.
- [Vercel Dashboard](https://vercel.com/dashboard) — estados vazios objetivos e indicadores discretos de conectividade.

## Anti-referências
- Casas de apostas comerciais — banners piscantes, urgência artificial, contadores regressivos e quase-vitórias simuladas.
- Templates SaaS genéricos com gradiente roxo — gradientes roxo/rosa, textos em gradiente e excesso de cartões aninhados.

## Voz
- Tom: clínico
- Tempo verbal: presente padrão para estado atual; passado para histórico verificado
- Frases banidas: "jogue agora", "última chance", "ganhe fácil", "aproveite já", "bônus imperdível"

## Acessibilidade
- WCAG: AA (mínimo 4.5:1 em texto e 3:1 em controles)
- Locale: pt-BR primário
- Sensibilidade a motion: respeitar `prefers-reduced-motion` (sim, obrigatório)
- Daltonismo: todo estado usa texto + ícone além de cor

## Restrições
- Tailwind CSS v4 com tokens semânticos OKLCH e modo escuro padrão
- Fontes 100% locais (`font-src 'self'` no CSP, zero chamadas externas)
- Nenhuma biblioteca pesada redundante na fundação UI
