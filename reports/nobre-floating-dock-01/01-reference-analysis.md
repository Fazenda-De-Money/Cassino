# 01 — Análise das Referências (Magic UI + Aceternity UI)

## Magic UI — Dock (`magicui.design/docs/components/dock`)
- **Conceitos aproveitados:** magnificação progressiva por distância horizontal do ponteiro (`useMotionValue` + `useTransform` + `useSpring`), elasticidade controlada (`mass: 0.1, stiffness: 150, damping: 12`), distância de influência (`100px`), retorno natural ao repouso e tooltips acima dos ícones.
- **Adaptação NobreBet:** magnificação restrita a ponteiro preciso (`pointerType === "mouse"`) e aplicada somente ao slot interno do ícone (`transform: scale`) para nunca deslocar o alvo clicável (`>= 44×44px`).

## Aceternity UI — Floating Dock (`ui.aceternity.com/components/floating-dock`)
- **Conceitos aproveitados:** cápsula flutuante descolada das bordas da tela, efeito vidro fosco, separação de comportamento desktop/mobile e menu expansível complementar (`Mais`) com entrada/saída animadas.
- **Adaptação NobreBet:** painel complementar com acesso direto a Favoritos, Recentes, Notificações, Preferências, Segurança, Privacidade, Central de Suporte e Sair da conta, com fechamento por botão ou `Escape` e retorno de foco.
