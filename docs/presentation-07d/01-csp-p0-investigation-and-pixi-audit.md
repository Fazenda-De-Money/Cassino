# Auditoria Forense CSP P0 e Compatibilidade PixiJS (Missão 07D)

## 1. Achados Exatos no Repositório (`06D` vs `07D`)

- **Arquivo de headers HTTP (`next.config.ts`):** `apps/player/next.config.ts:16-19` permanece **100% inalterado** desde `b8dd3a5`. A política ativa é:
  `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`
- **Diretiva CSP alterada:** **nenhuma**. O token `'unsafe-eval'` **nunca** foi adicionado em `script-src`, headers HTTP ou `<meta>` CSP.
- **Alteração aplicada na 06D (`1d962e5`):** carregamento dinâmico sob demanda do submódulo oficial `pixi.js/unsafe-eval` em `apps/player/src/components/presentation-05d/models/EmeraldRoulettePixi.tsx:68` e `EmeraldSlotsPixi.tsx:61` (com declaração ambient `apps/player/src/lib/presentation/pixi-unsafe-eval.d.ts`).

## 2. Motivo Técnico e Dependência Responsável

- **Dependência responsável:** `pixi.js@8.23.0` (`package.json:19`).
- **Causa-raiz:** em build padrão sem `'unsafe-eval'`, o núcleo do PixiJS v8 executa `AbstractRenderer._unsafeEvalCheck()` (`AbstractRenderer.mjs:284`) usando `new Function(...)` (`utils/browser/unsafeEvalSupported.mjs:8`) e geradores JIT de upload GL (`generateUniformsSync.mjs:55`, `GenerateShaderSyncCode.mjs:67`, `compileBufferSync.mjs:52`, `generateParticleUpdateFunction.mjs:39`).
- Sob CSP estrita sem `'unsafe-eval'`, `app.init()` lançava `Error: Current environment does not allow unsafe-eval, please use pixi.js/unsafe-eval module to enable support.` — capturado em fallback para SVG na missão 05D.

## 3. Auditoria do Mecanismo `pixi.js/unsafe-eval`

- Apesar do nome histórico herdado da v5–v7, `apps/player/node_modules/pixi.js/lib/unsafe-eval/init.mjs` instala **exclusivamente polyfills estáticos sem `eval()` ou `new Function()`**:
  - Override de `AbstractRenderer.prototype._unsafeEvalCheck` e `UboSystem.prototype._systemCheck` (no-op).
  - Substituição dos 5 geradores JIT por `generateUniformsSyncPolyfill`, `generateUboSyncPolyfillSTD40/WGSL`, `generateShaderSyncPolyfill` e `generateParticleUpdatePolyfill`.
- Verificação direta nos arquivos `.mjs`/`.js` em `node_modules/pixi.js/lib/unsafe-eval/`: **`0` ocorrências de `eval(` ou `new Function`**.

## 4. Abrangência, Impacto na Fronteira de Segurança e Guardas

- **Abrangência:** restrito apenas aos chunks lazy WebGL dos modelos `roulette_eu` e `slots_3x1`; catálogo `/mobile-shell-preview` não carrega `pixi.js` (`pixiChunkLoaded: false`).
- **Impacto na fronteira de segurança:** zero relaxamento de CSP em toda a aplicação (`OWASP Content Security Policy Cheat Sheet` atendido sem `'unsafe-eval'`).
- **Fail-safe garantido:** caso WebGL seja bloqueado por ambiente ou perca contexto (`webglcontextlost`), `EmeraldRouletteStage` e `EmeraldSlotsStage` preservam fallback SVG/DOM com resultado determinístico do `EventBook`.
- **Nota para T3 (`components/renderer/`):** `PixiRouletteCanvas.tsx` e `PixiSlotsCanvas.tsx` não foram editados pelo T4; caso mantenham WebGL sob a mesma CSP, recomenda-se importar `pixi.js/unsafe-eval` ou manter fallback SVG.
