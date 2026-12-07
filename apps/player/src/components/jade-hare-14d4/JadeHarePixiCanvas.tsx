"use client";

import { useEffect, useRef } from "react";
import type { Graphics as PixiGraphics, Sprite as PixiSprite, Text as PixiText, Texture as PixiTexture } from "pixi.js";
import type { RabbitAnimationState } from "@/lib/jade-hare-14d4/rabbit-rig";
import type { JadeSceneId } from "@/lib/jade-hare-14d4/scene-director";
import {
  HARE_SYMBOL_ORDER,
  HARE_SYMBOLS,
  type HareGrid343Snapshot,
  type HareSymbolId,
} from "@/lib/jade-hare-14d4/symbols";
import type { VisualPresentationState } from "@/lib/presentation/event-book-types";
import type { FallbackReason } from "@/lib/presentation/use-presentation-controller";
import {
  attachContextLossHandlers,
  createPixiTeardownController,
  hasWebGlRuntimeApi,
  loadLocalPixiTexture,
  resolvePixiRuntimeConfig,
} from "@/lib/renderer/pixi-lifecycle";
import { mountHareTopRig } from "./hare-rig-stage";
import {
  buildHare343Frame,
  buildHareReelShade,
  buildHareVolumetricRays,
  CELL_H,
  drawHareWinningLinesAndContours,
  REEL_ROWS,
  REEL_TOP_Y,
  REEL_W,
  REEL_X,
  SCENE_H,
  SCENE_W,
} from "./hare-scene-draw";

export interface JadeHarePixiCanvasProps {
  readonly grid: HareGrid343Snapshot;
  readonly won: boolean;
  readonly visualState: VisualPresentationState;
  readonly sceneId: JadeSceneId;
  readonly progress: number;
  readonly subscribeProgress: (cb: (progress: number) => void) => () => void;
  readonly cinematicProgress: number | null;
  readonly reducedMotion: boolean;
  readonly quickSpin: boolean;
  readonly accessibleText: string;
  readonly onFallbackRequired: (reason: Exclude<FallbackReason, null>) => void;
  readonly onGpuStats?: (textures: number, tickers: number) => void;
}

export interface JadeHareRuntimeMetrics {
  webglActive: boolean;
  fpsAvg: number;
  frameTimeP95Ms: number;
  drawFrames: number;
  drawCallsEstimate: number;
  textureCount: number;
  phase: string;
  sceneState: JadeSceneId;
  rigState: RabbitAnimationState;
  earLeftRot: number;
  earRightRot: number;
  goldMix: number;
  cinematicProgress: number;
  reelSpinActive: boolean;
}

declare global {
  interface Window {
    __jadeHareMetrics?: JadeHareRuntimeMetrics;
  }
}

const STOP_PROGRESS = [0.62, 0.81, 0.98] as const;
const REEL_CYCLES = [7, 10, 13] as const;

function easeOutBackClamp(u: number): number {
  const t = Math.max(0, Math.min(1, u));
  const c1 = 1.45;
  return 1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export function JadeHarePixiCanvas(props: JadeHarePixiCanvasProps) {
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
          backgroundColor: 0x0f0c29,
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
          earLeftTex,
          earRightTex,
          armLeftTex,
          armRightTex,
          skateTex,
          goldPoseTex,
          leapPoseTex,
          ...symTexList
        ] = await Promise.all([
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/backgrounds/hare-neon-pagoda.webp"),
          loadLocalPixiTexture(PIXI, "/art/animation-lab-14d2/env-sky-clouds.webp"),
          loadLocalPixiTexture(PIXI, "/art/animation-lab-14d2/env-banner-jade.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-rig/hare-torso.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-rig/hare-head.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-rig/hare-ear-left.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-rig/hare-ear-right.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-rig/hare-arm-left.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-rig/hare-arm-right.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-rig/hare-accessory-skate.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-poses/hare-celebrate-gold.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-poses/hare-foreground-leap.webp"),
          ...HARE_SYMBOLS.map((s) => loadLocalPixiTexture(PIXI, s.webpSrc)),
        ]);
        if (teardown.isDisposed() || !host) return;

        const symTexMap = {} as Record<HareSymbolId, PixiTexture>;
        HARE_SYMBOLS.forEach((s, i) => {
          symTexMap[s.id] = symTexList[i]!;
        });

        app.canvas.setAttribute("data-testid", "jade-hare-pixi-canvas");
        app.canvas.setAttribute("aria-label", `Lebre de Jade 3-4-3 WebGL · ${propsRef.current.accessibleText}`);
        app.canvas.dataset.webglActive = "true";
        app.canvas.style.width = "100%";
        app.canvas.style.height = "100%";
        app.canvas.style.display = "block";
        host.replaceChildren(app.canvas);
        propsRef.current.onGpuStats?.(HARE_SYMBOLS.length + 12, 1);

        // Camada 0–3: Background, nuvens parallax, MeshPlane banners, luz volumétrica
        const bgSprite = new PIXI.Sprite(backdropTex);
        bgSprite.scale.set(Math.max(SCENE_W / backdropTex.width, SCENE_H / backdropTex.height));
        bgSprite.anchor.set(0.5);
        bgSprite.position.set(SCENE_W / 2, SCENE_H / 2);
        app.stage.addChild(bgSprite);

        const cloudA = new PIXI.Sprite(cloudsTex);
        const cloudB = new PIXI.Sprite(cloudsTex);
        const cScale = SCENE_W / Math.max(1, cloudsTex.width);
        for (const cl of [cloudA, cloudB]) {
          cl.scale.set(cScale * 1.12);
          cl.y = -20;
          cl.alpha = 0.25;
        }
        app.stage.addChild(cloudA, cloudB);

        const tintSweep = new PIXI.Graphics().rect(0, 0, SCENE_W, SCENE_H).fill({ color: 0xf59e0b, alpha: 0.22 });
        tintSweep.blendMode = "add";
        tintSweep.alpha = 0;
        app.stage.addChild(tintSweep);

        const makeClothBanner = (bx: number) => {
          const mesh = new PIXI.MeshPlane({ texture: bannerTex, verticesX: 6, verticesY: 10 });
          mesh.scale.set(62 / Math.max(1, bannerTex.width));
          mesh.position.set(bx, 98);
          mesh.alpha = 0.85;
          const buf = mesh.geometry.getBuffer("aPosition");
          const base = new Float32Array(buf.data);
          return { mesh, buf, base, heightPx: bannerTex.height };
        };
        const bannerLeft = makeClothBanner(6);
        const bannerRight = makeClothBanner(SCENE_W - 68);
        app.stage.addChild(bannerLeft.mesh, bannerRight.mesh);

        const raysGfx = buildHareVolumetricRays(PIXI);
        raysGfx.position.set(216, 148);
        app.stage.addChild(raysGfx);

        // Camada 5 & Camada 8 separadas para permitir 14D.5.1 em primeiro plano com os cilindros visíveis atrás
        const topRigLayer = new PIXI.Container();
        app.stage.addChild(topRigLayer);

        // Camada 6 & 7: Gabinete 3-4-3 + tambores + badges numéricos + reflexo metálico nas molduras
        const { paylineMedallions, shimmerMask } = buildHare343Frame(PIXI, app.stage);
        const shimmerBar = new PIXI.Graphics().rect(-42, 180, 46, 520).fill({ color: 0xfef9c3, alpha: 0.34 });
        shimmerBar.blendMode = "add";
        shimmerBar.rotation = 0.22;
        shimmerBar.mask = shimmerMask;
        app.stage.addChild(shimmerBar);

        const reelSprites: PixiSprite[][] = [];
        const reelLabels: PixiText[][] = [];
        for (let c = 0; c < 3; c++) {
          const rows = REEL_ROWS[c]!;
          const topY = REEL_TOP_Y[c]!;
          const mask = new PIXI.Graphics().rect(REEL_X[c]!, topY, REEL_W, rows * CELL_H).fill(0xffffff);
          app.stage.addChild(mask);
          const colContainer = new PIXI.Container();
          colContainer.mask = mask;
          const sprites: PixiSprite[] = [];
          const labels: PixiText[] = [];
          for (let s = 0; s < rows + 2; s++) {
            const sp = new PIXI.Sprite(symTexMap.golden_hare_ingot);
            sp.anchor.set(0.5);
            sp.position.set(REEL_X[c]! + REEL_W / 2, topY + (s - 0.5) * CELL_H);
            colContainer.addChild(sp);
            sprites.push(sp);

            const txt = new PIXI.Text({
              text: "",
              style: {
                fill: 0x451a03,
                fontSize: 20,
                fontWeight: "900",
                fontFamily: "ui-monospace, monospace",
                stroke: { color: 0xfef9c3, width: 3 },
              },
            });
            txt.anchor.set(0.5);
            txt.position.set(REEL_X[c]! + REEL_W / 2, topY + (s - 0.5) * CELL_H + 2);
            txt.visible = false;
            colContainer.addChild(txt);
            labels.push(txt);
          }
          app.stage.addChild(colContainer);
          reelSprites.push(sprites);
          reelLabels.push(labels);
        }
        buildHareReelShade(PIXI, app.stage);
        const paylinesGfx = new PIXI.Graphics();
        app.stage.addChild(paylinesGfx);

        const foregroundRigLayer = new PIXI.Container();
        app.stage.addChild(foregroundRigLayer);
        const rigHandle = mountHareTopRig(PIXI, topRigLayer, foregroundRigLayer, {
          torsoTex,
          headTex,
          earLeftTex,
          earRightTex,
          armLeftTex,
          armRightTex,
          skateTex,
          goldPoseTex,
          leapPoseTex,
        });

        // Camada 9: Partículas esmeralda & ouro sutis
        const particlesLayer = new PIXI.Container();
        const particles: { gfx: PixiGraphics; x: number; y: number; vy: number; phase: number }[] = [];
        for (let i = 0; i < 20; i++) {
          const gfx = new PIXI.Graphics()
            .circle(0, 0, 1.8 + (i % 3) * 0.7)
            .fill(i % 2 === 0 ? 0xfacc15 : 0x34d399);
          gfx.blendMode = "add";
          const x = 24 + ((i * 57) % (SCENE_W - 48));
          const y = 70 + ((i * 89) % (SCENE_H - 180));
          gfx.position.set(x, y);
          particlesLayer.addChild(gfx);
          particles.push({ gfx, x, y, vy: 18 + (i % 4) * 7, phase: i * 0.7 });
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

          const { grid, won, visualState, sceneId, reducedMotion, quickSpin, accessibleText, cinematicProgress } =
            propsRef.current;
          const isSpinning = visualState === "PREPARING" || visualState === "PLAYING";
          const isRevealed = visualState === "REVEALING" || visualState === "COMPLETED";
          const p = Math.max(0, Math.min(1, progressRef.current));

          if (app.canvas.getAttribute("aria-label") !== `Lebre de Jade 3-4-3 WebGL · ${accessibleText}`) {
            app.canvas.setAttribute("aria-label", `Lebre de Jade 3-4-3 WebGL · ${accessibleText}`);
          }

          const { pose, cinematic } = rigHandle.update({
            dtSec,
            elapsedSec,
            isSpinning,
            isRevealed,
            won,
            cinematicProgress,
            reducedMotion,
          });

          const speedMul = quickSpin ? 0.65 : 1;
          for (let c = 0; c < 3; c++) {
            const rows = REEL_ROWS[c]!;
            const topY = REEL_TOP_Y[c]!;
            const sprites = reelSprites[c]!;
            const labels = reelLabels[c]!;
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
              const lbl = labels[s]!;
              const rowLogical = s - 1;
              let symId: HareSymbolId;
              if (!rolling && rowLogical >= 0 && rowLogical < rows) {
                symId = grid.columns[c]![rowLogical]!;
              } else {
                const ringIdx = Math.abs(baseIndex + s + c * 2) % HARE_SYMBOL_ORDER.length;
                symId = HARE_SYMBOL_ORDER[ringIdx]!;
              }
              const tex = symTexMap[symId];
              if (sp.texture !== tex) sp.texture = tex;
              const fit = 84 / Math.max(1, tex.width, tex.height);
              const isWin = isRevealed && won && rowLogical >= 0 && rowLogical < rows && grid.highlightedKeys.has(`${c}:${rowLogical}`);
              const pulse = (isWin || cinematic.active) && !reducedMotion ? 1 + 0.06 * Math.sin(elapsedSec * 7) : 1;
              const yPos = topY + (rowLogical + 0.5 + frac) * CELL_H;
              sp.scale.set(fit * pulse, fit * pulse * (rolling ? 1.13 : 1));
              sp.alpha = rolling ? 0.9 : isRevealed && won && !isWin && !cinematic.active ? 0.48 : 1;
              sp.y = yPos;

              const badgeText = !rolling && rowLogical >= 0 && rowLogical < rows ? grid.prizeBadges[`${c}:${rowLogical}`] : undefined;
              if (symId === "prize_plaque" && badgeText) {
                if (lbl.text !== badgeText) lbl.text = badgeText;
                lbl.y = yPos + 2;
                lbl.visible = true;
              } else {
                lbl.visible = false;
              }
            }
          }

          const contourAlpha = cinematic.active
            ? cinematic.symbolContourAlpha
            : isRevealed && (won || sceneId === "SCENE_ALTERNATIVE_LAYOUT")
              ? 0.92
              : 0;
          drawHareWinningLinesAndContours(
            paylinesGfx,
            isRevealed && won ? grid.winningLines : [],
            grid.highlightedKeys,
            contourAlpha,
            reducedMotion ? 0 : Math.sin(elapsedSec * 6),
          );
          paylineMedallions.forEach(({ lineNum, gfx }) => {
            const active = isRevealed && won && grid.winningLines.includes(lineNum);
            gfx.scale.set(active ? 1.2 : 1);
            gfx.alpha = isRevealed && won && !active ? 0.52 : 0.96;
          });

          // Efeitos ambientais e reflexo metálico 14D.5.1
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
                data[i] = bx + Math.sin(elapsedSec * 2.8 + ratio * 4) * (9 * ratio);
                data[i + 1] = by;
              }
              b.buf.update();
            }
          }

          const shimmerX = cinematic.active ? -40 + cinematic.frameShimmer * 520 : ((elapsedSec * 70) % 520) - 40;
          shimmerBar.x = reducedMotion ? -120 : shimmerX;
          shimmerBar.alpha = cinematic.active ? 0.42 : 0.14;
          tintSweep.alpha = cinematic.active ? cinematic.volumetricIntensity * 0.24 : pose.goldMix * 0.16;
          raysGfx.rotation += reducedMotion ? 0 : dtSec * (0.28 + (cinematic.active ? 1.4 : pose.goldMix * 1.1));
          raysGfx.alpha = 0.2 + (cinematic.active ? cinematic.volumetricIntensity * 0.55 : pose.goldMix * 0.42);

          const pMul = reducedMotion ? 0 : cinematic.active ? 2.6 : 1;
          for (const pt of particles) {
            pt.y -= pt.vy * pMul * dtSec;
            if (pt.y < 36) pt.y = SCENE_H - 150;
            pt.gfx.x = pt.x + (reducedMotion ? 0 : Math.sin(elapsedSec * 1.6 + pt.phase) * 7);
            pt.gfx.y = pt.y;
            pt.gfx.alpha = 0.26 + (cinematic.active ? 0.45 : pose.goldMix * 0.25);
          }

          const sorted = [...dtHistory].sort((a, b) => a - b);
          const avgMs = sorted.length > 0 ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 16.6;
          window.__jadeHareMetrics = {
            webglActive: true,
            fpsAvg: Number((1000 / Math.max(1, avgMs)).toFixed(1)),
            frameTimeP95Ms: Number((sorted[Math.floor(sorted.length * 0.95)] ?? 16.6).toFixed(2)),
            drawFrames: frameCount,
            drawCallsEstimate: 14,
            textureCount: HARE_SYMBOLS.length + 12,
            phase: visualState,
            sceneState: sceneId,
            rigState: pose.state,
            earLeftRot: pose.leftEarRot,
            earRightRot: pose.rightEarRot,
            goldMix: pose.goldMix,
            cinematicProgress: Number((cinematicProgress ?? 0).toFixed(3)),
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

  return <div ref={hostRef} data-testid="jade-hare-pixi-stage" className="h-full w-full" />;
}
