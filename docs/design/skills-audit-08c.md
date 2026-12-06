# Auditoria de Skills Externas — Missão 08C (Terminal 3)

Inspeção somente leitura das cinco referências aprovadas para direção artística e qualidade de interface, executada sem instaladores externos, login, upload, publicação ou sobrescrita das regras permanentes do CORE_ZERO.

| Repositório / Fonte | Licença | Arquivos Relevantes Auditados | Regras Incorporadas em `CORE_ZERO` |
| --- | --- | --- | --- |
| `pbakaus/impeccable` | Apache-2.0 | `SKILL.md`, vocabulário de revisão (`polish`, `audit`, `critique`) | Combate a templates genéricos ("AI slop"), revisão por contraste/hierarquia/espaçamento e coerência editorial. |
| `Leonxlnx/taste-skill` | MIT | `skills/taste-skill/SKILL.md` (`design-taste-frontend`) | Inspeção real em browser multi-viewport, ativos gráficos reais sem placeholders e eliminação de ruído técnico. |
| `emilkowalski/skills` | MIT | `skills/skills/emil-design-eng/SKILL.md` (`emil-design-eng`, `animate`) | Micro-interações contidas (`150–200ms ease-out`), ausência de efeitos compulsivos e suporte restrito a `prefers-reduced-motion`. |
| `vercel-labs/agent-skills` | MIT | `README.md`, `web-design-guidelines/SKILL.md` | Formato aberto `SKILL.md`, revisão objetiva `arquivo:linha`, composição server/client limpa e foco em performance UI. |
| `vercel-labs/web-interface-guidelines` | MIT | `README.md`, `command.md` | Checklist de 100+ regras: `focus-visible`, alvos `>= 44px`, `tabular-nums`, rotulagem de formulários, contraste AA e temas dark/light. |

## Adaptação Local e Fronteira de Segurança

1. **Artefato derivado local:** `.agents/skills/core-zero-emerald-art-direction/SKILL.md` consolida apenas critérios verificáveis adaptados à identidade **Esmeralda Clássica**.
2. **Hierarquia normativa preservada:** `LOCAL_ONLY = TRUE`, `REAL_MONEY_ENABLED = FALSE`, CSP estrita sem `'unsafe-eval'`, sem sidebar fixa nem bottom-nav global no Player, e isolamento administrativo `06C` prevalecem sobre qualquer diretriz externa.
3. **Bibliotecas adicionais bloqueadas nesta fase:** mantidos exclusivamente os componentes atuais, CSS tokens, SVG/DOM e PixiJS já auditados (zero Three.js, Motion, GSAP, Anime.js ou React Spring).
