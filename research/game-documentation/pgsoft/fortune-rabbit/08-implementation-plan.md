# Plano Técnico de Implementação — 14D.3 + 14D.4 + 14D.5.1

1. **14D.3 (Guardião Lince Polido):** unificar 100% da arte 3D-shaded em `apps/player/public/art/guardian-lynx-14d/` (cabeça, tronco, membros, transformação solar e 7 símbolos no mesmo shader/luz), ampliar grade `3×3` e compactar o plinto inferior para zerar o vão vazio.
2. **14D.4 (Lebre de Jade `3-4-3`):** implementar `apps/player/src/lib/jade-hare-14d4/` (`symbols.ts`, `rabbit-rig.ts` com 12 estados + física de orelhas, `scene-director.ts` com 8 cenas, `jade-audio-synth.ts`) e componentes `apps/player/src/components/jade-hare-14d4/` sobre o palco PixiJS v8 CSP-safe.
3. **14D.5.1 (Sequência Cinematográfica Integrada):** integrar cena sem popup bloqueante em `JadeHarePixiCanvas.tsx` + `JadeHareExperience.tsx` com iluminação volumétrica, contornos dourados nos símbolos, destaque em primeiro plano, transformação 24k, contador tabular sobreposto e acorde Web Audio sincronizado.
4. **Animation Lab (`14d2`):** manter `obsidian-bull` intacto por padrão e adicionar perfis selecionáveis `guardian-lynx` e `jade-hare` (`14` controles independentes).
5. **Verificação:** `vitest`, `tsc`, `eslint`, `next build`, Playwright nas 9 resoluções + 7 vídeos E–K + vídeo antes/depois 14D.3 + regressões (`obsidian-bull`, `animation-lab-14d2`, `game-lab-13d2`) + `semgrep`.
