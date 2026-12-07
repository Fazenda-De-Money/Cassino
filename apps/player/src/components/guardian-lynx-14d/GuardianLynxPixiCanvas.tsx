"use client";

import { useEffect, useRef } from "react";
import type { Graphics as PixiGraphics, Sprite as PixiSprite, Texture as PixiTexture } from "pixi.js";
import { type CharacterAnimationState } from "@/lib/animation-lab-14d2/character-rig";
import {
  LYNX_SYMBOL_ORDER,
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
  readonly accessibleText: string;
  readonly onFallbackRequired: (reason: Exclude<FallbackReason, null>) => void;
  readonly onGpuStats?: (textures: number, tickers: number) => void;
}

interface FloatingParticle {
  gfx: PixiGraphics;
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
  rigState: CharacterAnimationState;
  materialGoldMix: number;
  reelSpinActive: boolean;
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
  const c1 = 1.45;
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
          backgroundColor: 0x1e080c,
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
        const [
          backdropTex,
          cloudsTex,
          bannerTex,
          torsoTex,
          headTex,
          armScrollTex,
          armPawTex,
          solarLynxTex,
          ...symTexList
        ] = await Promise.all([
          loadLocalPixiTexture(PIXI, "/art/guardian-lynx-14d/lynx-temple-backdrop.webp"),
          loadLocalPixiTexture(PIXI, "/art/animation-lab-14d2/env-sky-clouds.webp"),
          loadLocalPixiTexture(PIXI, "/art/animation-lab-14d2/env-banner-jade.webp"),
          loadLocalPixiTexture(PIXI, "/art/guardian-lynx-14d/rig/lynx-torso.webp"),
          loadLocalPixiTexture(PIXI, "/art/guardian-lynx-14d/rig/lynx-head.webp"),
          loadLocalPixiTexture(PIXI, "/art/guardian-lynx-14d/rig/lynx-arm-scroll.webp"),
          loadLocalPixiTexture(PIXI, "/art/guardian-lynx-14d/rig/lynx-arm-paw.webp"),
          loadLocalPixiTexture(PIXI, "/art/guardian-lynx-14d/rig/lynx-transformed-solar.webp"),
          ...LYNX_SYMBOLS.map((s) => loadLocalPixiTexture(PIXI, s.webpSrc)),
        ]);
        if (teardown.isDisposed() || !host) return;

        const symTexMap = {} as Record<LynxSymbolId, PixiTexture>;
        LYNX_SYMBOLS.forEach((s, i) => {
          symTexMap[s.id] = symTexList[i]!;
        });

        app.canvas.setAttribute("data-testid", "guardian-lynx-pixi-canvas");
        app.canvas.setAttribute("aria-label", `Guardião Lince Esmeralda 3×3 WebGL · ${propsRef.current.accessibleText}`);
        app.canvas.dataset.webglActive = "true";
        app.canvas.style.width = "100%";
        app.canvas.style.height = "100%";
        app.canvas.style.display = "block";
        host.replaceChildren(app.canvas);
        propsRef.current.onGpuStats?.(LYNX_SYMBOLS.length + 8, 1);

        // Camada 0: Templo 9:16 + Nuvens em Parallax + Estandartes MeshPlane
        const bgSprite = new PIXI.Sprite(backdropTex);
        const scaleCover = Math.max(SCENE_W / backdropTex.width, SCENE_H / backdropTex.height);
        bgSprite.scale.set(scaleCover);
        bgSprite.anchor.set(0.5);
        bgSprite.position.set(SCENE_W / 2, SCENE_H / 2);
        app.stage.addChild(bgSprite);

        const cloudA = new PIXI.Sprite(cloudsTex);
        const cloudB = new PIXI.Sprite(cloudsTex);
        const cloudScale = SCENE_W / Math.max(1, cloudsTex.width);
        for (const cl of [cloudA, cloudB]) {
          cl.scale.set(cloudScale * 1.15);
          cl.y = -18;
          cl.alpha = 0.28;
        }
        app.stage.addChild(cloudA, cloudB);

        const makeClothBanner = (bx: number) => {
          const mesh = new PIXI.MeshPlane({ texture: bannerTex, verticesX: 6, verticesY: 10 });
          mesh.scale.set(66 / Math.max(1, bannerTex.width));
          mesh.position.set(bx, 108);
          mesh.alpha = 0.85;
          const buf = mesh.geometry.getBuffer("aPosition");
          const base = new Float32Array(buf.data);
          return { mesh, buf, base, heightPx: bannerTex.height };
        };
        const bannerLeft = makeClothBanner(6);
        const bannerRight = makeClothBanner(SCENE_W - 72);
        app.stage.addChild(bannerLeft.mesh, bannerRight.mesh);

        // Raios solares volumétricos no arco superior atrás do Guardião
        const solarRays = buildSolarAuraRays(PIXI);
        solarRays.position.set(216, 152);
        app.stage.addChild(solarRays);

        const topAuraGlow = new PIXI.Graphics();
        topAuraGlow.ellipse(216, 150, 128, 76).fill({ color: 0xfacc15, alpha: 0.2 });
        topAuraGlow.blendMode = "add";
        app.stage.addChild(topAuraGlow);

        // Camada 1: Rig Articulado 14D.2 do Guardião Lince NO TOPO (atrás da viga superior do 3×3)
        const rigHandle = mountLynxTopRig(PIXI, app.stage, {
          torsoTex,
          headTex,
          armScrollTex,
          armPawTex,
          solarLynxTex,
        });

        // Camada 2: Moldura 3×3 carmim-ouro + tambores + medalhões 1-5 (sobrepõe a base do torso)
        const { paylineMedallions, headerCrestGem } = buildLynxTempleFrame(PIXI, app.stage);
        const reelSprites: PixiSprite[][] = [];
        for (let c = 0; c < 3; c++) {
          const topY = REEL_TOP_Y;
          const mask = new PIXI.Graphics().rect(REEL_X[c]!, topY, REEL_W, REEL_ROWS * CELL_H).fill(0xffffff);
          app.stage.addChild(mask);
          const colContainer = new PIXI.Container();
          colContainer.mask = mask;
          const sprites: PixiSprite[] = [];
          for (let s = 0; s < REEL_ROWS + 2; s++) {
            const sp = new PIXI.Sprite(symTexMap.imperial_ingot);
            sp.anchor.set(0.5);
            sp.position.set(REEL_X[c]! + REEL_W / 2, topY + (s - 0.5) * CELL_H);
            colContainer.addChild(sp);
            sprites.push(sp);
          }
          app.stage.addChild(colContainer);
          reelSprites.push(sprites);
        }
        buildLynxReelShade(PIXI, app.stage);
        const paylinesGfx = new PIXI.Graphics();
        app.stage.addChild(paylinesGfx);

        // Camada 3: Partículas solares e esmeralda
        const particlesLayer = new PIXI.Container();
        const particles: FloatingParticle[] = [];
        for (let i = 0; i < 22; i++) {
          const gfx = new PIXI.Graphics()
            .circle(0, 0, 1.8 + (i % 3) * 0.8)
            .fill(i % 2 === 0 ? 0xfacc15 : 0x6ee7b7);
          gfx.blendMode = "add";
          const x = 24 + ((i * 59) % (SCENE_W - 48));
          const y = 70 + ((i * 83) % (SCENE_H - 160));
          gfx.position.set(x, y);
          particlesLayer.addChild(gfx);
          particles.push({
            gfx,
            x,
            y,
            vy: 16 + (i % 4) * 6,
            drift: 7 + (i % 4) * 3,
            phase: i * 0.65,
            baseAlpha: 0.28 + (i % 4) * 0.1,
          });
        }
        app.stage.addChild(particlesLayer);

        let elapsedSec = 0;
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

          if (app.canvas.getAttribute("aria-label") !== `Guardião Lince Esmeralda 3×3 WebGL · ${accessibleText}`) {
            app.canvas.setAttribute("aria-label", `Guardião Lince Esmeralda 3×3 WebGL · ${accessibleText}`);
          }

          // Atualiza cilindros 3×3
          const speedMul = quickSpin ? 0.65 : 1;
          for (let c = 0; c < 3; c++) {
            const sprites = reelSprites[c]!;
            const stopAt = STOP_PROGRESS[c]! * speedMul;
            const localU = isSpinning && !reducedMotion ? Math.min(1, p / stopAt) : 1;
            const eased = isSpinning && !reducedMotion ? easeOutBackClamp(localU) : 1;
            const totalSteps = REEL_CYCLES[c]! * REEL_ROWS;
            const rawOffset = (1 - eased) * totalSteps;
            const baseIndex = Math.floor(rawOffset);
            const frac = rawOffset - baseIndex;
            const rolling = isSpinning && !reducedMotion && localU < 0.99;

            for (let s = 0; s < sprites.length; s++) {
              const sp = sprites[s]!;
              const rowLogical = s - 1;
              let symId: LynxSymbolId;
              if (!rolling && rowLogical >= 0 && rowLogical < REEL_ROWS) {
                symId = grid.columns[c]![rowLogical]!;
              } else {
                const ringIdx = Math.abs(baseIndex + s + c * 2) % LYNX_SYMBOL_ORDER.length;
                symId = LYNX_SYMBOL_ORDER[ringIdx]!;
              }
              const tex = symTexMap[symId];
              if (sp.texture !== tex) sp.texture = tex;
              const fit = 94 / Math.max(1, tex.width, tex.height);
              const isWinCell =
                isRevealed && won && rowLogical >= 0 && rowLogical < REEL_ROWS && grid.highlightedKeys.has(`${c}:${rowLogical}`);
              const pulse = isWinCell && !reducedMotion ? 1 + 0.08 * Math.sin(elapsedSec * 7) : 1;
              sp.scale.set(fit * pulse, fit * pulse * (rolling ? 1.13 : 1));
              sp.alpha = rolling ? 0.9 : isRevealed && won && !isWinCell ? 0.45 : 1;
              sp.y = REEL_TOP_Y + (rowLogical + 0.5 + frac) * CELL_H;
            }
          }

          // Linhas e medalhões vencedores 1..5
          if (isRevealed && won) {
            drawLynxWinningLines(paylinesGfx, grid.winningLines, reducedMotion ? 0 : Math.sin(elapsedSec * 6), grid.fullGridSurge);
            paylineMedallions.forEach(({ lineNum, gfx }) => {
              const active = grid.winningLines.includes(lineNum);
              gfx.scale.set(active ? 1.24 : 0.94);
              gfx.alpha = active ? 1 : 0.55;
            });
          } else {
            paylinesGfx.clear();
            paylineMedallions.forEach(({ gfx }) => {
              gfx.scale.set(1);
              gfx.alpha = isSpinning ? 0.72 : 0.95;
            });
          }

          // Máquina de estados do Rig 14D.2 acoplada à rodada
          const { rigState: targetRigState, goldReveal } = rigHandle.update({
            dtSec,
            elapsedSec,
            isSpinning,
            isRevealed,
            won,
            reducedMotion,
          });

          // Parallax Nuvens + MeshPlane estandartes + raios solares
          if (!reducedMotion) {
            const cSpan = cloudA.width;
            const cx = ((elapsedSec * 14) % cSpan + cSpan) % cSpan;
            cloudA.x = -cx;
            cloudB.x = cSpan - cx;

            for (const b of [bannerLeft, bannerRight]) {
              const data = b.buf.data as Float32Array;
              for (let i = 0; i < data.length; i += 2) {
                const bx = b.base[i]!;
                const by = b.base[i + 1]!;
                const ratio = Math.max(0, by / Math.max(1, b.heightPx));
                data[i] = bx + Math.sin(elapsedSec * 2.8 + ratio * 4) * (10 * ratio);
                data[i + 1] = by;
              }
              b.buf.update();
            }
          }

          solarRays.rotation += reducedMotion ? 0 : dtSec * (0.24 + goldReveal * 1.4);
          solarRays.alpha = 0.2 + goldReveal * 0.52;
          topAuraGlow.alpha = 0.18 + goldReveal * 0.42 + (reducedMotion ? 0 : 0.06 * Math.sin(elapsedSec * 3));
          headerCrestGem.scale.set(reducedMotion ? 1 : 1 + 0.07 * Math.sin(elapsedSec * 2.8));

          const pSpeed = reducedMotion ? 0 : 1 + goldReveal * 1.9;
          for (const pt of particles) {
            pt.y -= pt.vy * pSpeed * dtSec;
            if (pt.y < 36) pt.y = SCENE_H - 120;
            pt.gfx.x = pt.x + (reducedMotion ? 0 : Math.sin(elapsedSec * 1.5 + pt.phase) * pt.drift);
            pt.gfx.y = pt.y;
            pt.gfx.alpha = pt.baseAlpha + goldReveal * 0.3;
          }

          const sorted = [...dtHistory].sort((a, b) => a - b);
          const avgMs = sorted.length > 0 ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 16.6;
          window.__guardianLynxMetrics = {
            webglActive: true,
            fpsAvg: Number((1000 / Math.max(1, avgMs)).toFixed(1)),
            frameTimeP95Ms: Number((sorted[Math.floor(sorted.length * 0.95)] ?? 16.6).toFixed(2)),
            drawFrames: frameCount,
            phase: visualState,
            rigState: targetRigState,
            materialGoldMix: Number(goldReveal.toFixed(3)),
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

  return <div ref={hostRef} data-testid="guardian-lynx-pixi-stage" className="h-full w-full" />;
}
