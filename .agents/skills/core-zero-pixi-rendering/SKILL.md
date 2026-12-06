---
name: core-zero-pixi-rendering
description: Padrões seguros de renderização 2D/WebGL em PixiJS v8 para os palcos Esmeralda Clássica sob CSP estrita.
---
# CORE_ZERO Pixi Rendering

## Objetivo
Manter os palcos `pixi.js@8.23.0` nítidos, fluidos (`60 FPS`), desacoplados da Home e 100% compatíveis com CSP restritiva sem `'unsafe-eval'` global.

## Quando utilizar
Ao evoluir ou depurar `EmeraldRoulettePixi`, `EmeraldSlotsPixi`, adapters de apresentação e futuras otimizações `MEDIUM`/`HIGH`.

## Regras obrigatórias
- **CSP inegociável:** Importar sempre `import "pixi.js/unsafe-eval";` antes de inicializar `Application` em `pixi.js@8` para aplicar os polyfills estáticos sem `eval`/`new Function`. Nunca alterar `next.config.ts` para liberar `'unsafe-eval'`.
- **Contratos congelados:** PixiJS apenas apresenta desfechos recebidos de `StagePresentationSession` (`@core-zero/consumer-lab@0.2.0`); proibido RNG local ou ajuste de resultado visual.
- **Lazy loading e contexto único:** Manter chunk `pixi` ausente do bundle da home (`/mobile-shell-preview`) e limitar a **1 contexto WebGL ativo por rota** (crucial no Safari iOS).
- **Resolução e ciclo de vida:** Usar `resolution: Math.min(window.devicePixelRatio || 1, 2)` (`<= 1.5` no tier mobile `MEDIUM` futuro), `autoDensity: true`, pausa em `visibilitychange`, e `destroy(true, { children: true, texture: true })` garantido no unmount (`activeResourcesAfterUnmount === 0`).
- **Fallback obrigatório:** Manter listener `webglcontextlost` migrando sem exceção para o palco SVG correspondente e preservando o resultado já revelado.

## Exemplos
- **Sprites e vetores nítidos:** Desenhar formas vetoriais em `PIXI.Graphics` (`shape-then-fill` da API v8) evitando emojis de sistema que variam entre Android/iOS/Linux.
- **Adaptação de estado:** Alinhar `onRevealResult` e `onRoundComplete` para nunca lançar erro após revelação em caso de perda de contexto GPU.

## Erros comuns
- Usar sintaxe legada da v7 (`beginFill`/`endFill`) no PixiJS v8.
- Deixar ticker rodando com componente desmontado ou em background.

## Critérios de aceite
- `pixiChunkLoaded === false` na home, `FPS >= 55` (meta `60 FPS`) na Roleta/Cilindros em GPU física e Software, `0` violações CSP e fallback SVG íntegro em `webglcontextlost`.

## Checklist
- [ ] `pixi.js/unsafe-eval` presente e `0` violações CSP?
- [ ] Zero emojis de sistema e boa nitidez em `dpr` 1–2?
- [ ] Contexto único WebGL limpo no unmount (`__czActivePresentationResources === 0`)?
- [ ] Fallback SVG testado sob `webglcontextlost`?

## Proveniência das referências
- `pixijs/pixijs-skills` (`skills/pixijs/SKILL.md`, `references/*` e `skills/pixijs-3d/SKILL.md`, commit `9378438426`, `MIT`).
- `vercel-labs/agent-skills` (`skills/{react-best-practices,composition-patterns}/SKILL.md`, commit `5a37a6329f`, `MIT`).
