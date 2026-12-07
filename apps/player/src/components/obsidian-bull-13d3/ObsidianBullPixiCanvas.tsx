"use client";

import { useEffect, useRef } from "react";
import type { Graphics as PixiGraphics, Sprite as PixiSprite, Texture as PixiTexture } from "pixi.js";
import type { VisualPresentationState } from "@/lib/presentation/event-book-types";
import type { FallbackReason } from "@/lib/presentation/use-presentation-controller";
import {
  attachContextLossHandlers,
  createPixiTeardownController,
  hasWebGlRuntimeApi,
  loadLocalPixiTexture,
  resolvePixiRuntimeConfig,
} from "@/lib/renderer/pixi-lifecycle";
import {
  OBSIDIAN_SYMBOL_ORDER,
  OBSIDIAN_SYMBOLS,
  type Grid343Snapshot,
  type ObsidianSymbolId,
} from "@/lib/obsidian-bull-13d3/symbols";
import {
  buildArchitecturalFrame,
  buildAuraRays,
  buildForegroundCrystals,
  buildReelCylinderShade,
  CELL_H,
  drawWinningPaylines,
  REEL_ROWS,
  REEL_TOP_Y,
  REEL_W,
  REEL_X,
  SCENE_H,
  SCENE_W,
} from "./pixi-scene-draw";

export interface ObsidianBullPixiCanvasProps {
  readonly grid: Grid343Snapshot;
  readonly won: boolean;
  readonly visualState: VisualPresentationState;
  readonly progress: number;
  readonly subscribeProgress: (cb: (progress: number) => void) => () => void;
  readonly reducedMotion: boolean;
  readonly quickSpin: boolean;
  readonly accessibleText: string;
  readonly onFallbackRequired: (reason: Exclude<FallbackReason, null>) => void;
  readonly onGpuStats?: (textures: number, tickers: number) => void;
}

interface Particle {
  gfx: PixiGraphics;
  x: number;
  y: number;
  vy: number;
  drift: number;
  phase: number;
  baseAlpha: number;
}

interface ObsidianRuntimeMetrics {
  webglActive: boolean;
  fpsAvg: number;
  frameTimeP95Ms: number;
  drawFrames: number;
  phase: string;
  mascotBobY: number;
  reelSpinActive: boolean;
}

declare global {
  interface Window {
    __obsidianBullMetrics?: ObsidianRuntimeMetrics;
  }
}

const STOP_PROGRESS = [0.64, 0.82, 0.98] as const;
const REEL_CYCLES = [7, 10, 13] as const;

function easeOutBackClamp(u: number): number {
  const t = Math.max(0, Math.min(1, u));
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export function ObsidianBullPixiCanvas(props: ObsidianBullPixiCanvasProps) {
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
    let appInstance: InstanceType<typeof import("pixi.js").Application> | null = null;

    const onVisibility = () => {
      if (!appInstance) return;
      if (document.hidden) appInstance.ticker.stop();
      else appInstance.ticker.start();
    };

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
          backgroundColor: 0x090f0c,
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
        appInstance = app;
      } catch {
        if (!teardown.isDisposed()) propsRef.current.onFallbackRequired("webgl_unavailable");
        return;
      }

      try {
        const [backdropTex, bullIdleTex, bullSurgeTex, ...symTexList] = await Promise.all([
          loadLocalPixiTexture(PIXI, "/art/obsidian-bull-13d3/sanctuary-backdrop.webp"),
          loadLocalPixiTexture(PIXI, "/art/obsidian-bull-13d3/guardian-bull-idle.webp"),
          loadLocalPixiTexture(PIXI, "/art/obsidian-bull-13d3/guardian-bull-surge.webp"),
          ...OBSIDIAN_SYMBOLS.map((s) => loadLocalPixiTexture(PIXI, s.webpSrc)),
        ]);
        if (teardown.isDisposed() || !host) return;

        const symTexMap = {} as Record<ObsidianSymbolId, PixiTexture>;
        OBSIDIAN_SYMBOLS.forEach((s, i) => {
          symTexMap[s.id] = symTexList[i]!;
        });

        app.canvas.setAttribute("data-testid", "obsidian-pixi-canvas");
        app.canvas.setAttribute("aria-label", `Touro Obsidiana 3-4-3 WebGL · ${propsRef.current.accessibleText}`);
        app.canvas.dataset.webglActive = "true";
        app.canvas.style.width = "100%";
        app.canvas.style.height = "100%";
        app.canvas.style.display = "block";
        host.replaceChildren(app.canvas);
        propsRef.current.onGpuStats?.(OBSIDIAN_SYMBOLS.length + 3, 1);

        // Camada 0: Cenário ilustrado 9:16 + partículas ambientes
        const bgSprite = new PIXI.Sprite(backdropTex);
        const scaleCover = Math.max(SCENE_W / backdropTex.width, SCENE_H / backdropTex.height);
        bgSprite.scale.set(scaleCover);
        bgSprite.anchor.set(0.5);
        bgSprite.position.set(SCENE_W / 2, SCENE_H / 2);
        app.stage.addChild(bgSprite);

        const particlesLayer = new PIXI.Container();
        const particles: Particle[] = [];
        for (let i = 0; i < 24; i++) {
          const gfx = new PIXI.Graphics();
          const radius = 1.6 + (i % 3) * 0.9;
          gfx.circle(0, 0, radius).fill(i % 2 === 0 ? 0xf7d06b : 0x34d399);
          gfx.blendMode = "add";
          const x = 32 + ((i * 53) % (SCENE_W - 64));
          const y = 80 + ((i * 97) % (SCENE_H - 180));
          gfx.position.set(x, y);
          particlesLayer.addChild(gfx);
          particles.push({ gfx, x, y, vy: 14 + (i % 5) * 6, drift: 8 + (i % 4) * 3, phase: i * 0.7, baseAlpha: 0.32 + (i % 4) * 0.12 });
        }
        app.stage.addChild(particlesLayer);

        // Camada 1: Moldura 3-4-3 + rolos mascarados + faixa de pergaminho
        const { paylineGems, headerGem } = buildArchitecturalFrame(PIXI, app.stage);
        const reelSprites: PixiSprite[][] = [];
        for (let c = 0; c < 3; c++) {
          const rows = REEL_ROWS[c]!;
          const topY = REEL_TOP_Y[c]!;
          const mask = new PIXI.Graphics().rect(REEL_X[c]!, topY, REEL_W, rows * CELL_H).fill(0xffffff);
          app.stage.addChild(mask);
          const colContainer = new PIXI.Container();
          colContainer.mask = mask;
          const sprites: PixiSprite[] = [];
          for (let s = 0; s < rows + 2; s++) {
            const sp = new PIXI.Sprite(symTexMap.emerald_crown);
            sp.anchor.set(0.5);
            sp.position.set(REEL_X[c]! + REEL_W / 2, topY + (s - 0.5) * CELL_H);
            colContainer.addChild(sp);
            sprites.push(sp);
          }
          app.stage.addChild(colContainer);
          reelSprites.push(sprites);
        }
        buildReelCylinderShade(PIXI, app.stage);
        const paylinesGfx = new PIXI.Graphics();
        app.stage.addChild(paylinesGfx);

        // Camada 2 & 3: Aura rotativa + Guardião integrado no palco inferior + cristais frontais
        const auraRays = buildAuraRays(PIXI);
        auraRays.position.set(216, 668);
        app.stage.addChild(auraRays);

        const guardianAuraGlow = new PIXI.Graphics();
        guardianAuraGlow.ellipse(216, 675, 118, 92).fill({ color: 0x22c55e, alpha: 0.24 });
        guardianAuraGlow.blendMode = "add";
        app.stage.addChild(guardianAuraGlow);

        const bullBaseScale = 224 / Math.max(1, bullIdleTex.height);
        const bullIdle = new PIXI.Sprite(bullIdleTex);
        bullIdle.anchor.set(0.5, 1);
        bullIdle.position.set(216, 786);
        bullIdle.scale.set(bullBaseScale);
        app.stage.addChild(bullIdle);

        const bullSurge = new PIXI.Sprite(bullSurgeTex);
        bullSurge.anchor.set(0.5, 1);
        bullSurge.position.set(216, 792);
        bullSurge.scale.set(206 / Math.max(1, bullSurgeTex.height));
        bullSurge.alpha = 0;
        app.stage.addChild(bullSurge);

        buildForegroundCrystals(PIXI, app.stage);

        let elapsedSec = 0;
        let surgeMix = 0;
        let frameCount = 0;
        const dtHistory: number[] = [];

        app.ticker.add((ticker) => {
          const dtSec = Math.min(0.05, ticker.deltaMS / 1000);
          elapsedSec += dtSec;
          frameCount += 1;
          dtHistory.push(ticker.deltaMS);
          if (dtHistory.length > 60) dtHistory.shift();

          const { grid, won, visualState, reducedMotion, quickSpin, accessibleText } = propsRef.current;
          const isSpinning = visualState === "PREPARING" || visualState === "PLAYING";
          const isRevealed = visualState === "REVEALING" || visualState === "COMPLETED";
          const p = Math.max(0, Math.min(1, progressRef.current));

          if (app.canvas.getAttribute("aria-label") !== `Touro Obsidiana 3-4-3 WebGL · ${accessibleText}`) {
            app.canvas.setAttribute("aria-label", `Touro Obsidiana 3-4-3 WebGL · ${accessibleText}`);
          }

          // Atualiza cilindros 3-4-3
          const speedMul = quickSpin ? 0.65 : 1;
          for (let c = 0; c < 3; c++) {
            const rows = REEL_ROWS[c]!;
            const topY = REEL_TOP_Y[c]!;
            const sprites = reelSprites[c]!;
            const stopAt = STOP_PROGRESS[c]! * speedMul;
            const localU = isSpinning && !reducedMotion ? Math.min(1, p / stopAt) : 1;
            const eased = isSpinning && !reducedMotion ? easeOutBackClamp(localU) : 1;
            const totalSteps = REEL_CYCLES[c]! * rows;
            const rawOffset = (1 - eased) * totalSteps;
            const baseIndex = Math.floor(rawOffset);
            const frac = rawOffset - baseIndex;
            const rolling = isSpinning && !reducedMotion && localU < 0.99;

            for (let s = 0; s < sprites.length; s++) {
              const sp = sprites[s]!;
              const rowLogical = s - 1;
              let symId: ObsidianSymbolId;
              if (!rolling && rowLogical >= 0 && rowLogical < rows) {
                symId = grid.columns[c]![rowLogical]!;
              } else {
                const ringIdx = Math.abs(baseIndex + s + c * 3) % OBSIDIAN_SYMBOL_ORDER.length;
                symId = OBSIDIAN_SYMBOL_ORDER[ringIdx]!;
              }
              const tex = symTexMap[symId];
              if (sp.texture !== tex) sp.texture = tex;
              const fit = 80 / Math.max(tex.width, tex.height);
              const isWinCell = isRevealed && won && rowLogical >= 0 && rowLogical < rows && grid.highlightedKeys.has(`${c}:${rowLogical}`);
              const pulse = isWinCell && !reducedMotion ? 1 + 0.08 * Math.sin(elapsedSec * 7) : 1;
              sp.scale.set(fit * pulse, fit * pulse * (rolling ? 1.13 : 1));
              sp.alpha = rolling ? 0.9 : isRevealed && won && !isWinCell ? 0.48 : 1;
              sp.y = topY + (rowLogical + 0.5 + frac) * CELL_H;
            }
          }

          // Linhas e gemas vencedoras
          if (isRevealed && won) {
            drawWinningPaylines(paylinesGfx, grid.winningLines, reducedMotion ? 0 : Math.sin(elapsedSec * 6));
            paylineGems.forEach((gem, idx) => {
              const active = grid.winningLines.includes(idx + 1);
              gem.scale.set(active ? 1.24 : 0.96);
              gem.alpha = active ? 1 : 0.55;
            });
          } else {
            paylinesGfx.clear();
            paylineGems.forEach((gem) => {
              gem.scale.set(1);
              gem.alpha = isSpinning ? 0.72 : 0.95;
            });
          }

          // Guardião animado contínuo (repouso orgânico + surge em movimento)
          const targetSurge = isSpinning ? 1 : isRevealed && won ? 0.75 : 0;
          surgeMix += (targetSurge - surgeMix) * (reducedMotion ? 1 : Math.min(1, dtSec * 6.5));
          const bob = reducedMotion ? 0 : Math.sin(elapsedSec * 2.2 - 0.5) * 3.8;
          const breath = reducedMotion ? 0 : Math.sin(elapsedSec * 2.2) * 0.024;
          const sway = reducedMotion ? 0 : Math.sin(elapsedSec * 1.15) * 0.018;

          bullIdle.alpha = 1 - surgeMix;
          bullSurge.alpha = surgeMix;
          const yLift = -surgeMix * 3 + bob;
          bullIdle.position.set(216, 786 + yLift);
          bullIdle.scale.set(bullBaseScale * (1 - breath * 0.45), bullBaseScale * (1 + breath));
          bullIdle.rotation = sway;

          const surgeBase = 206 / Math.max(1, bullSurgeTex.height);
          const surgePulse = reducedMotion ? 1 : 1 + 0.025 * Math.sin(elapsedSec * 5);
          bullSurge.position.set(216, 792 + yLift);
          bullSurge.scale.set(surgeBase * (1 + surgeMix * 0.035) * surgePulse);
          bullSurge.rotation = -sway * 0.7;

          auraRays.rotation += reducedMotion ? 0 : dtSec * (0.28 + surgeMix * 1.4);
          auraRays.alpha = 0.22 + surgeMix * 0.48;
          guardianAuraGlow.alpha = 0.2 + surgeMix * 0.34 + (reducedMotion ? 0 : 0.08 * Math.sin(elapsedSec * 3));
          headerGem.scale.set(reducedMotion ? 1 : 1 + 0.06 * Math.sin(elapsedSec * 2.6));

          // Partículas ambientes
          const pSpeed = reducedMotion ? 0 : 1 + surgeMix * 1.8;
          for (const pt of particles) {
            pt.y -= pt.vy * pSpeed * dtSec;
            if (pt.y < 60) pt.y = SCENE_H - 130;
            pt.gfx.x = pt.x + (reducedMotion ? 0 : Math.sin(elapsedSec * 1.4 + pt.phase) * pt.drift);
            pt.gfx.y = pt.y;
            pt.gfx.alpha = pt.baseAlpha + surgeMix * 0.28;
          }

          const sorted = [...dtHistory].sort((a, b) => a - b);
          const avgMs = sorted.length > 0 ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 16.6;
          window.__obsidianBullMetrics = {
            webglActive: true,
            fpsAvg: Number((1000 / Math.max(1, avgMs)).toFixed(1)),
            frameTimeP95Ms: Number((sorted[Math.floor(sorted.length * 0.95)] ?? 16.6).toFixed(2)),
            drawFrames: frameCount,
            phase: visualState,
            mascotBobY: Number(yLift.toFixed(2)),
            reelSpinActive: isSpinning,
          };
        });

        document.addEventListener("visibilitychange", onVisibility);
        if (!document.hidden) app.ticker.start();
      } catch {
        if (!teardown.isDisposed()) propsRef.current.onFallbackRequired("webgl_context_lost");
      }
    }

    void mount();

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      appInstance = null;
      teardown.dispose();
    };
  }, []);

  return <div ref={hostRef} data-testid="obsidian-pixi-stage" className="h-full w-full" />;
}
