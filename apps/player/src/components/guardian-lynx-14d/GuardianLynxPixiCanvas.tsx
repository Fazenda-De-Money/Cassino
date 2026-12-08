"use client";

import { useEffect, useRef } from "react";
import type { Graphics as PixiGraphics, Sprite as PixiSprite, Texture as PixiTexture } from "pixi.js";
import type { LynxExpressionId, LynxPoseId, LynxScenePhase } from "@/lib/guardian-lynx-14d/scene-controller";
import {
  buildDeterministicReelStrip,
  LYNX_SYMBOLS,
  type Grid3x3Snapshot,
  type LynxSymbolId,
} from "@/lib/guardian-lynx-14d/symbols";
import type { VisualPresentationState } from "@/lib/presentation/event-book-types";
import type { FallbackReason } from "@/lib/presentation/use-presentation-controller";
import {
  attachContextLossHandlers,
  createPixiTeardownController,
  hasWebGlRuntimeApi,
  loadLocalPixiTexture,
  resolvePixiRuntimeConfig,
} from "@/lib/renderer/pixi-lifecycle";
import { mountLynxTopRig } from "./lynx-rig-stage";
import {
  buildLynxReelShade,
  buildLynxTempleFrame,
  buildSolarAuraRays,
  CELL_H,
  drawLynxWinningLines,
  REEL_ROWS,
  REEL_TOP_Y,
  REEL_W,
  REEL_X,
  SCENE_H,
  SCENE_W,
} from "./lynx-scene-draw";

export interface GuardianLynxPixiCanvasProps {
  readonly grid: Grid3x3Snapshot;
  readonly won: boolean;
  readonly visualState: VisualPresentationState;
  readonly progress: number;
  readonly subscribeProgress: (cb: (progress: number) => void) => () => void;
  readonly reducedMotion: boolean;
  readonly quickSpin: boolean;
  readonly paused: boolean;
  readonly expression: LynxExpressionId;
  readonly pose: LynxPoseId;
  readonly goldenActive: boolean;
  readonly scenePhase: LynxScenePhase;
  readonly phaseProgress: number;
  readonly accessibleText: string;
  readonly onFallbackRequired: (reason: Exclude<FallbackReason, null>) => void;
  readonly onGpuStats?: (textures: number, tickers: number) => void;
}

interface PooledParticle {
  sprite: PixiSprite;
  x: number;
  y: number;
  vy: number;
  drift: number;
  phase: number;
  baseAlpha: number;
}

export interface GuardianLynxRuntimeMetrics {
  webglActive: boolean;
  fpsAvg: number;
  frameTimeP95Ms: number;
  drawFrames: number;
  phase: string;
  scenePhase: LynxScenePhase;
  expression: LynxExpressionId;
  pose: LynxPoseId;
  materialGoldMix: number;
  paused: boolean;
  reelSpinActive: boolean;
  texturesLoaded: number;
}

declare global {
  interface Window {
    __guardianLynxMetrics?: GuardianLynxRuntimeMetrics;
  }
}

const STOP_PROGRESS = [0.60, 0.80, 0.98] as const;
const REEL_CYCLES = [7, 10, 13] as const;

function easeOutBackClamp(u: number): number {
  const t = Math.max(0, Math.min(1, u));
  const c1 = 1.15;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export function GuardianLynxPixiCanvas(props: GuardianLynxPixiCanvasProps) {
  const { progress, subscribeProgress } = props;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  const progressRef = useRef(progress);

  useEffect(() => {
    propsRef.current = props;
  }, [props]);

  useEffect(() => {
    progressRef.current = progress;
    return subscribeProgress((next) => {
      progressRef.current = next;
    });
  }, [progress, subscribeProgress]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (!hasWebGlRuntimeApi()) {
      propsRef.current.onFallbackRequired("webgl_unavailable");
      return;
    }

    const teardown = createPixiTeardownController();

    async function mount() {
      let PIXI: typeof import("pixi.js");
      let app: InstanceType<typeof import("pixi.js").Application>;
      try {
        [PIXI] = await Promise.all([import("pixi.js"), import("pixi.js/unsafe-eval")]);
        if (teardown.isDisposed() || !host) return;

        const cfg = resolvePixiRuntimeConfig({ maxFps: 60 });
        app = new PIXI.Application();
        await app.init({
          width: SCENE_W,
          height: SCENE_H,
          backgroundColor: 0x0b1411,
          antialias: cfg.antialias,
          resolution: cfg.resolution,
          autoDensity: true,
          preference: cfg.preference,
          powerPreference: cfg.powerPreference,
          autoStart: false,
        });
        app.ticker.maxFPS = cfg.maxFps;
        const detach = attachContextLossHandlers(app.canvas, () => {
          propsRef.current.onFallbackRequired("webgl_context_lost");
        });
        if (!teardown.registerApp(app, detach)) return;
      } catch {
        if (!teardown.isDisposed()) propsRef.current.onFallbackRequired("webgl_unavailable");
        return;
      }

      try {
        const expIds: LynxExpressionId[] = ["neutral", "alert", "smile", "surprise", "roar", "eyes_closed"];
        const [
          bgTex,
          midTex,
          fgTex,
          torsoTex,
          headTex,
          armLTex,
          armRTex,
          capeTex,
          goldOverlayTex,
          poseCrossedTex,
          poseRaisedTex,
          poseGoldenTex,
          sparkEmeraldTex,
          sparkGoldTex,
          ...restTex
        ] = await Promise.all([
          loadLocalPixiTexture(PIXI, "/art/games/guardian-lynx/backgrounds/temple-bg.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/guardian-lynx/backgrounds/temple-mid.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/guardian-lynx/backgrounds/temple-fg.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/guardian-lynx/rig/torso_armor.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/guardian-lynx/rig/head_base.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/guardian-lynx/rig/arm_L.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/guardian-lynx/rig/arm_R.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/guardian-lynx/rig/cape_back.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/guardian-lynx/rig/gold_overlay.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/guardian-lynx/poses/crossed_arms.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/guardian-lynx/poses/raised_arms.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/guardian-lynx/poses/golden_pose.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/guardian-lynx/effects/spark-emerald.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/guardian-lynx/effects/spark-gold.webp"),
          ...expIds.map((id) => loadLocalPixiTexture(PIXI, `/art/games/guardian-lynx/expressions/${id}.webp`)),
          ...LYNX_SYMBOLS.map((s) => loadLocalPixiTexture(PIXI, s.webpSrc)),
        ]);
        if (teardown.isDisposed() || !host) return;

        const expTexMap = {} as Record<LynxExpressionId, PixiTexture>;
        expIds.forEach((id, i) => {
          expTexMap[id] = restTex[i]!;
        });
        const symTexMap = {} as Record<LynxSymbolId, PixiTexture>;
        LYNX_SYMBOLS.forEach((s, i) => {
          symTexMap[s.id] = restTex[expIds.length + i]!;
        });
        const texturesLoaded = 14 + expIds.length + LYNX_SYMBOLS.length;

        app.canvas.setAttribute("data-testid", "guardian-lynx-pixi-canvas");
        app.canvas.setAttribute("aria-label", `Guardião Lynx Templo de Jade 3×3 · ${propsRef.current.accessibleText}`);
        app.canvas.dataset.webglActive = "true";
        app.canvas.style.width = "100%";
        app.canvas.style.height = "100%";
        app.canvas.style.display = "block";
        host.replaceChildren(app.canvas);
        propsRef.current.onGpuStats?.(texturesLoaded, 1);

        // Plano 0: Templo de Jade (fundo arquitetônico) + Plano 1: luz/lanternas (temple-mid)
        const addCoverLayer = (tex: PixiTexture, alpha = 1) => {
          const sp = new PIXI.Sprite(tex);
          sp.scale.set(Math.max(SCENE_W / Math.max(1, tex.width), SCENE_H / Math.max(1, tex.height)));
          sp.anchor.set(0.5);
          sp.position.set(SCENE_W / 2, SCENE_H / 2);
          sp.alpha = alpha;
          app.stage.addChild(sp);
          return sp;
        };
        addCoverLayer(bgTex, 1);
        const midLayer = addCoverLayer(midTex, 0.85);

        const solarRays = buildSolarAuraRays(PIXI);
        solarRays.position.set(216, 146);
        app.stage.addChild(solarRays);

        // Camada de Personagem Articulado V2
        const rigHandle = mountLynxTopRig(PIXI, app.stage, {
          torsoTex,
          headTex,
          armLTex,
          armRTex,
          capeTex,
          goldOverlayTex,
          expressions: expTexMap,
          poses: {
            crossed_arms: poseCrossedTex,
            raised_arms: poseRaisedTex,
            golden_pose: poseGoldenTex,
          },
        });

        // Camada 2: Moldura Templo de Jade & Ouro + 3 cilindros com tiras anti-teleporte
        const { paylineMedallions, headerCrestGem } = buildLynxTempleFrame(PIXI, app.stage);
        const reelSprites: PixiSprite[][] = [];
        for (let c = 0; c < 3; c++) {
          const mask = new PIXI.Graphics().rect(REEL_X[c]!, REEL_TOP_Y, REEL_W, REEL_ROWS * CELL_H).fill(0xffffff);
          app.stage.addChild(mask);
          const colContainer = new PIXI.Container();
          colContainer.mask = mask;
          const sprites: PixiSprite[] = [];
          for (let s = 0; s < REEL_ROWS + 2; s++) {
            const sp = new PIXI.Sprite(symTexMap.paw_medallion);
            sp.anchor.set(0.5);
            sp.position.set(REEL_X[c]! + REEL_W / 2, REEL_TOP_Y + (s - 0.5) * CELL_H);
            colContainer.addChild(sp);
            sprites.push(sp);
          }
          app.stage.addChild(colContainer);
          reelSprites.push(sprites);
        }
        buildLynxReelShade(PIXI, app.stage);
        const paylinesGfx = new PIXI.Graphics();
        app.stage.addChild(paylinesGfx);

        // Plano 3: primeiro plano (vinheta arquitetônica) + pooling fixo de 20 partículas suaves
        addCoverLayer(fgTex, 0.9);
        const particlesLayer = new PIXI.Container();
        const particles: PooledParticle[] = [];
        for (let i = 0; i < 20; i++) {
          const sp = new PIXI.Sprite(i % 2 === 0 ? sparkEmeraldTex : sparkGoldTex);
          sp.anchor.set(0.5);
          sp.scale.set(0.14 + (i % 3) * 0.05);
          sp.blendMode = "add";
          const x = 24 + ((i * 59) % (SCENE_W - 48));
          const y = 60 + ((i * 83) % (SCENE_H - 160));
          sp.position.set(x, y);
          particlesLayer.addChild(sp);
          particles.push({
            sprite: sp,
            x,
            y,
            vy: 14 + (i % 4) * 5,
            drift: 6 + (i % 3) * 2.5,
            phase: i * 0.65,
            baseAlpha: 0.25 + (i % 4) * 0.08,
          });
        }
        app.stage.addChild(particlesLayer);

        // Cache de tiras determinísticas por coluna evitando qualquer teleporte na parada
        let cachedGridRef: Grid3x3Snapshot | null = null;
        let cachedStrips: readonly LynxSymbolId[][] = [[], [], []];
        let elapsedSec = 0;
        let frameCount = 0;
        const dtHistory: number[] = [];

        app.ticker.add((ticker) => {
          const {
            grid,
            won,
            visualState,
            reducedMotion,
            quickSpin,
            paused,
            expression,
            pose,
            goldenActive,
            scenePhase,
            phaseProgress,
            accessibleText,
          } = propsRef.current;

          if (cachedGridRef !== grid) {
            cachedGridRef = grid;
            cachedStrips = [0, 1, 2].map((c) => buildDeterministicReelStrip(grid.columns[c]!, REEL_CYCLES[c]!, c));
          }

          const dtSec = paused ? 0 : Math.min(0.05, ticker.deltaMS / 1000);
          elapsedSec += dtSec;
          frameCount += 1;
          dtHistory.push(ticker.deltaMS);
          if (dtHistory.length > 60) dtHistory.shift();

          const isSpinning = visualState === "PREPARING" || visualState === "PLAYING";
          const isRevealed = visualState === "REVEALING" || visualState === "COMPLETED";
          const p = Math.max(0, Math.min(1, progressRef.current));

          const nextLabel = `Guardião Lynx Templo de Jade 3×3 · ${accessibleText}`;
          if (app.canvas.getAttribute("aria-label") !== nextLabel) {
            app.canvas.setAttribute("aria-label", nextLabel);
          }

          // Cilindros 3×3 com tira contínua até rawOffset=0 (zero teleporte!)
          const speedMul = quickSpin ? 0.65 : 1;
          const tailPad = 2;
          for (let c = 0; c < 3; c++) {
            const sprites = reelSprites[c]!;
            const strip = cachedStrips[c]!;
            const stopAt = STOP_PROGRESS[c]! * speedMul;
            const localU = isSpinning && !reducedMotion ? Math.min(1, p / stopAt) : 1;
            const eased = isSpinning && !reducedMotion ? easeOutBackClamp(localU) : 1;
            const totalSteps = REEL_CYCLES[c]! * REEL_ROWS;
            const rawOffset = (1 - eased) * totalSteps;
            const baseIndex = Math.floor(rawOffset);
            const frac = rawOffset - baseIndex;
            const rolling = isSpinning && !reducedMotion && localU < 0.995;

            for (let s = 0; s < sprites.length; s++) {
              const sp = sprites[s]!;
              const rowLogical = s - 1;
              const stripIdx = Math.max(0, Math.min(strip.length - 1, tailPad + baseIndex + rowLogical));
              const symId = strip[stripIdx] ?? grid.columns[c]![Math.max(0, Math.min(2, rowLogical))]!;
              const tex = symTexMap[symId];
              if (sp.texture !== tex) sp.texture = tex;
              const fit = 94 / Math.max(1, tex.width, tex.height);
              const isWinCell =
                isRevealed && won && rowLogical >= 0 && rowLogical < REEL_ROWS && grid.highlightedKeys.has(`${c}:${rowLogical}`);
              const pulse = isWinCell && !reducedMotion ? 1 + 0.06 * Math.sin(elapsedSec * 6) : 1;
              sp.scale.set(fit * pulse, fit * pulse * (rolling ? 1.1 : 1));
              sp.alpha = rolling ? 0.92 : isRevealed && won && !isWinCell ? 0.45 : 1;
              sp.y = REEL_TOP_Y + (rowLogical + 0.5 + frac) * CELL_H;
            }
          }

          if (isRevealed && won) {
            drawLynxWinningLines(paylinesGfx, grid.winningLines, reducedMotion ? 0 : Math.sin(elapsedSec * 5), grid.fullGridSurge);
            paylineMedallions.forEach(({ lineNum, gfx }) => {
              const active = grid.winningLines.includes(lineNum);
              gfx.scale.set(active ? 1.2 : 0.94);
              gfx.alpha = active ? 1 : 0.55;
            });
          } else {
            paylinesGfx.clear();
            paylineMedallions.forEach(({ gfx }) => {
              gfx.scale.set(1);
              gfx.alpha = isSpinning ? 0.72 : 0.95;
            });
          }

          const { goldMix } = rigHandle.update({
            elapsedSec,
            pose,
            expression,
            goldenActive,
            phase: scenePhase,
            phaseProgress,
            isSpinning,
            isRevealed,
            won,
            reducedMotion,
          });

          midLayer.alpha = reducedMotion ? 0.8 : 0.75 + 0.14 * Math.sin(elapsedSec * 1.6);
          solarRays.rotation += reducedMotion || paused ? 0 : dtSec * (0.18 + goldMix * 0.9);
          solarRays.alpha = 0.14 + goldMix * 0.36;
          headerCrestGem.scale.set(reducedMotion ? 1 : 1 + 0.06 * Math.sin(elapsedSec * 2.4));

          const pSpeed = reducedMotion || paused ? 0 : 1 + goldMix * 1.4;
          for (const pt of particles) {
            pt.y -= pt.vy * pSpeed * dtSec;
            if (pt.y < 36) pt.y = SCENE_H - 120;
            pt.sprite.x = pt.x + (reducedMotion ? 0 : Math.sin(elapsedSec * 1.4 + pt.phase) * pt.drift);
            pt.sprite.y = pt.y;
            pt.sprite.alpha = pt.baseAlpha + goldMix * 0.22;
          }

          const sorted = [...dtHistory].sort((a, b) => a - b);
          const avgMs = sorted.length > 0 ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 16.6;
          window.__guardianLynxMetrics = {
            webglActive: true,
            fpsAvg: Number((1000 / Math.max(1, avgMs)).toFixed(1)),
            frameTimeP95Ms: Number((sorted[Math.floor(sorted.length * 0.95)] ?? 16.6).toFixed(2)),
            drawFrames: frameCount,
            phase: visualState,
            scenePhase,
            expression,
            pose,
            materialGoldMix: Number(goldMix.toFixed(3)),
            paused,
            reelSpinActive: isSpinning,
            texturesLoaded,
          };
        });

        // Continua rodando mesmo em segundo plano (respeita apenas pause explícito do jogador)
        app.ticker.start();
      } catch {
        if (!teardown.isDisposed()) propsRef.current.onFallbackRequired("webgl_context_lost");
      }
    }

    void mount();

    return () => {
      teardown.dispose();
    };
  }, []);

  return <div ref={hostRef} data-testid="guardian-lynx-pixi-stage" className="h-full w-full" />;
}
