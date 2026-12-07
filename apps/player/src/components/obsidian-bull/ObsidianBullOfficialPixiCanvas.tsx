"use client";

import { useEffect, useRef } from "react";
import type { Graphics as PixiGraphics, Sprite as PixiSprite, Texture as PixiTexture } from "pixi.js";
import {
  FORTUNE_343_THEMES,
  type Fortune343GridSnapshot,
  type Fortune343ThemeId,
} from "@/lib/obsidian-bull/fortune-343-themes";
import {
  computeReelScrollTop,
  computeSpinGoldTransformProgress,
  resolveReelStripSymbol,
} from "@/lib/obsidian-bull/symbols";
import {
  attachContextLossHandlers,
  createPixiTeardownController,
  hasWebGlRuntimeApi,
  loadLocalPixiTexture,
  resolvePixiRuntimeConfig,
} from "@/lib/renderer/pixi-lifecycle";
import {
  buildArchitecturalFrame,
  buildAuraRays,
  buildFloorBlendAndShadow,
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

export type BullGameVisualPhase = "idle" | "spinning" | "won" | "lost";

export interface ObsidianBullOfficialPixiCanvasProps {
  readonly themeId?: Fortune343ThemeId;
  readonly grid: Fortune343GridSnapshot;
  readonly won: boolean;
  readonly phase: BullGameVisualPhase;
  readonly highPrizeGold: boolean;
  readonly progress: number;
  readonly reducedMotion: boolean;
  readonly accessibleText: string;
  readonly onFallbackRequired: () => void;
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

export interface ObsidianBullOfficialMetrics {
  webglActive: boolean;
  fpsAvg: number;
  drawFrames: number;
  phase: BullGameVisualPhase;
  goldMix: number;
  reelSpinActive: boolean;
}

declare global {
  interface Window {
    __obsidianBullOfficialMetrics?: ObsidianBullOfficialMetrics;
  }
}

const NORMAL_STOP_PROGRESS = [0.64, 0.82, 0.98] as const;
const NORMAL_REEL_CYCLES = [7, 10, 13] as const;
const HIGH_STOP_PROGRESS = [0.72, 0.98, 0.85] as const;
const HIGH_REEL_CYCLES = [15, 26, 20] as const;
const MESH_SEGS = 6;

interface BullMeshPose {
  node: InstanceType<typeof import("pixi.js").Container>;
  deform: (elapsedSec: number, surge: number, reduced: boolean) => void;
}

function createBullMeshNode(
  PIXI: typeof import("pixi.js"),
  tex: PixiTexture,
  targetHeightPx: number,
): BullMeshPose {
  const safeW = Math.max(1, tex.width);
  const safeH = Math.max(1, tex.height);
  const scale = targetHeightPx / safeH;

  try {
    const mesh = new PIXI.MeshPlane({
      texture: tex,
      verticesX: MESH_SEGS,
      verticesY: MESH_SEGS,
    });
    mesh.scale.set(scale);
    mesh.position.set(-safeW * scale * 0.5, -safeH * scale);

    const posBuffer = mesh.geometry.getBuffer("aPosition");
    const baseData = new Float32Array(posBuffer.data.length);
    baseData.set(posBuffer.data);

    const deform = (elapsedSec: number, surge: number, reduced: boolean) => {
      if (reduced) return;
      const data = posBuffer.data as Float32Array;
      const breath = Math.sin(elapsedSec * 2.4);
      const sway = Math.sin(elapsedSec * 1.4);
      const denom = MESH_SEGS - 1;
      for (let row = 0; row < MESH_SEGS; row++) {
        const normY = row / denom;
        const headWeight = Math.max(0, 1 - normY * 2.1);
        const torsoWeight = Math.sin(normY * Math.PI) * 0.85;
        for (let col = 0; col < MESH_SEGS; col++) {
          const normX = col / denom;
          const idx = (row * MESH_SEGS + col) * 2;
          const dx =
            (normX - 0.5) * safeW * (breath * 0.028 + surge * 0.036) * torsoWeight +
            (headWeight * sway * (4.2 + surge * 3.4)) / scale;
          const dy = -(1 - normY) * safeH * (breath * 0.034 + surge * 0.028);
          data[idx] = baseData[idx]! + dx;
          data[idx + 1] = baseData[idx + 1]! + dy;
        }
      }
      posBuffer.update();
    };
    return { node: mesh, deform };
  } catch {
    const sp = new PIXI.Sprite(tex);
    sp.anchor.set(0.5, 1);
    sp.scale.set(scale);
    const deform = (elapsedSec: number, surge: number, reduced: boolean) => {
      if (reduced) return;
      const breath = Math.sin(elapsedSec * 2.4) * 0.02;
      sp.scale.set(scale * (1 - breath * 0.4 + surge * 0.025), scale * (1 + breath + surge * 0.02));
      sp.rotation = Math.sin(elapsedSec * 1.4) * 0.016;
    };
    return { node: sp, deform };
  }
}

export function ObsidianBullOfficialPixiCanvas(props: ObsidianBullOfficialPixiCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  const settledColumnsRef = useRef(props.grid.columns);

  useEffect(() => {
    propsRef.current = props;
    if (props.phase !== "spinning") {
      settledColumnsRef.current = props.grid.columns;
    }
  }, [props]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (!hasWebGlRuntimeApi()) {
      propsRef.current.onFallbackRequired();
      return;
    }

    const teardown = createPixiTeardownController();
    let appInstance: InstanceType<typeof import("pixi.js").Application> | null = null;

    const onVisibility = () => {
      if (!appInstance) return;
      if (!document.hidden && !appInstance.ticker.started) appInstance.ticker.start();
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
        app.ticker.minFPS = 1;
        app.ticker.maxFPS = cfg.maxFps;
        const detach = attachContextLossHandlers(app.canvas, () => {
          propsRef.current.onFallbackRequired();
        });
        if (!teardown.registerApp(app, detach)) return;
        appInstance = app;
      } catch {
        if (!teardown.isDisposed()) propsRef.current.onFallbackRequired();
        return;
      }

      const theme = FORTUNE_343_THEMES[propsRef.current.themeId ?? "obsidian-bull"];
      const mascotHeightPx = theme.mascotLayout.heightPx;
      const mascotAnchorY = theme.mascotLayout.anchorY;

      try {
        const [baseBgTex, goldBgTex, bullIdleTex, bullGestureTex, bullGoldTex, ...symTexList] = await Promise.all([
          loadLocalPixiTexture(PIXI, theme.assets.backdrop),
          loadLocalPixiTexture(PIXI, theme.assets.backdropGold),
          loadLocalPixiTexture(PIXI, theme.assets.mascotIdle),
          loadLocalPixiTexture(PIXI, theme.assets.mascotGesture),
          loadLocalPixiTexture(PIXI, theme.assets.mascotGold),
          ...theme.symbols.map((s) => loadLocalPixiTexture(PIXI, s.webpSrc)),
        ]);
        if (teardown.isDisposed() || !host) return;

        const symTexMap: Record<string, PixiTexture> = {};
        theme.symbols.forEach((s, i) => {
          symTexMap[s.id] = symTexList[i]!;
        });

        app.canvas.setAttribute("data-testid", "obsidian-official-pixi-canvas");
        app.canvas.setAttribute("aria-label", `${theme.copy.pixiAriaPrefix} · ${propsRef.current.accessibleText}`);
        app.canvas.dataset.webglActive = "true";
        app.canvas.style.width = "100%";
        app.canvas.style.height = "100%";
        app.canvas.style.display = "block";
        host.replaceChildren(app.canvas);

        // Camada 0: Santuário Base + Santuário Forja Dourada
        const bgBase = new PIXI.Sprite(baseBgTex);
        const bgGold = new PIXI.Sprite(goldBgTex);
        for (const bg of [bgBase, bgGold]) {
          const s = Math.max(SCENE_W / bg.texture.width, SCENE_H / bg.texture.height);
          bg.scale.set(s);
          bg.anchor.set(0.5);
          bg.position.set(SCENE_W / 2, SCENE_H / 2);
        }
        bgGold.alpha = 0;
        app.stage.addChild(bgBase, bgGold);

        const particlesLayer = new PIXI.Container();
        const particles: Particle[] = [];
        for (let i = 0; i < 42; i++) {
          const gfx = new PIXI.Graphics();
          gfx.circle(0, 0, 1.7 + (i % 3) * 0.95).fill(0xffffff);
          gfx.tint = i % 2 === 0 ? 0xf7d06b : 0x34d399;
          gfx.blendMode = "add";
          const x = 24 + ((i * 53) % (SCENE_W - 48));
          const y = 76 + ((i * 97) % (SCENE_H - 180));
          gfx.position.set(x, y);
          particlesLayer.addChild(gfx);
          particles.push({ gfx, x, y, vy: 16 + (i % 6) * 7, drift: 9 + (i % 4) * 3.5, phase: i * 0.7, baseAlpha: 0.34 + (i % 4) * 0.14 });
        }
        app.stage.addChild(particlesLayer);

        // Camada 1: Moldura 3-4-3 + brilho dourado pulsante da forja + rolos + paylines
        const forgeFrameGlow = new PIXI.Graphics()
          .roundRect(14, 134, 404, 334, 22)
          .stroke({ width: 8, color: 0xfde047, alpha: 0.75 });
        forgeFrameGlow.roundRect(152, 82, 128, 432, 20).stroke({ width: 8, color: 0xfde047, alpha: 0.75 });
        forgeFrameGlow.blendMode = "add";
        forgeFrameGlow.alpha = 0;
        app.stage.addChild(forgeFrameGlow);

        const { paylineGems, headerGem, marqueeBulbs } = buildArchitecturalFrame(PIXI, app.stage, theme.palette, theme.crownStyle);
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
            const sp = new PIXI.Sprite(symTexList[0]!);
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

        // Camada 2 & 3: Rig 14D.2 do Touro Obsidiana integrado ao santuário
        const underBullLayer = new PIXI.Container();
        const overBullLayer = new PIXI.Container();
        app.stage.addChild(underBullLayer);

        const auraRays = buildAuraRays(PIXI, theme.palette.auraPrimary, theme.palette.auraSecondary);
        auraRays.position.set(216, theme.mascotLayout.auraY);
        underBullLayer.addChild(auraRays);

        const auraGlow = new PIXI.Graphics()
          .ellipse(216, theme.mascotLayout.auraGlowY, 126, 114)
          .fill({ color: 0xffffff, alpha: 0.24 });
        auraGlow.blendMode = "add";
        auraGlow.tint = theme.palette.auraSecondary;
        underBullLayer.addChild(auraGlow);

        const bullRoot = new PIXI.Container();
        bullRoot.position.set(SCENE_W / 2, mascotAnchorY);

        const basePoseGroup = new PIXI.Container();
        const idleRig = createBullMeshNode(PIXI, bullIdleTex, mascotHeightPx);
        const gestureRig = createBullMeshNode(PIXI, bullGestureTex, mascotHeightPx + 10);
        const goldRig = createBullMeshNode(PIXI, bullGoldTex, mascotHeightPx + 12);
        gestureRig.node.visible = false;
        goldRig.node.visible = false;
        basePoseGroup.addChild(idleRig.node, gestureRig.node);

        const baseMask = new PIXI.Graphics();
        const goldMask = new PIXI.Graphics();
        basePoseGroup.mask = baseMask;
        goldRig.node.mask = goldMask;

        const sweepLine = new PIXI.Graphics();
        sweepLine.blendMode = "add";

        const armorGlint = new PIXI.Graphics();
        armorGlint
          .moveTo(-18, -mascotHeightPx - 10)
          .lineTo(14, -mascotHeightPx - 10)
          .lineTo(-42, 10)
          .lineTo(-74, 10)
          .closePath()
          .fill({ color: 0xfef9c3, alpha: 0.28 });
        armorGlint.blendMode = "add";
        armorGlint.alpha = 0;

        bullRoot.addChild(basePoseGroup, goldRig.node, baseMask, goldMask, sweepLine, armorGlint);
        app.stage.addChild(bullRoot);
        buildFloorBlendAndShadow(PIXI, underBullLayer, overBullLayer);
        app.stage.addChild(overBullLayer);

        const winFlashOverlay = new PIXI.Graphics()
          .rect(0, 0, SCENE_W, SCENE_H)
          .fill({ color: 0xfef08a, alpha: 1 });
        winFlashOverlay.blendMode = "add";
        winFlashOverlay.alpha = 0;
        app.stage.addChild(winFlashOverlay);

        let elapsedSec = 0;
        let surgeMix = 0;
        let goldMix = 0;
        let wasWon = false;
        let winImpactSec = 0;
        let frameCount = 0;
        const dtHistory: number[] = [];

        app.ticker.add((ticker) => {
          const dtSec = Math.min(0.05, Math.max(0.001, ticker.deltaMS / 1000));
          elapsedSec += dtSec;
          frameCount += 1;
          dtHistory.push(ticker.deltaMS);
          if (dtHistory.length > 60) dtHistory.shift();

          const { grid, won, phase, highPrizeGold, progress, reducedMotion, accessibleText } =
            propsRef.current;
          const isSpinning = phase === "spinning";
          const isRevealed = phase === "won" || phase === "lost";
          const p = Math.max(0, Math.min(1, progress));

          if (app.canvas.getAttribute("aria-label") !== `${theme.copy.pixiAriaPrefix} · ${accessibleText}`) {
            app.canvas.setAttribute("aria-label", `${theme.copy.pixiAriaPrefix} · ${accessibleText}`);
          }

          // Fita física contínua nos 3 cilindros 3-4-3: símbolos reais descem do topo até o centro sem teleporte
          for (let c = 0; c < 3; c++) {
            const rows = REEL_ROWS[c]!;
            const topY = REEL_TOP_Y[c]!;
            const sprites = reelSprites[c]!;
            const stopAt = highPrizeGold ? HIGH_STOP_PROGRESS[c]! : NORMAL_STOP_PROGRESS[c]!;
            const localU = isSpinning && !reducedMotion ? Math.min(1, p / stopAt) : 1;
            const totalSteps = (highPrizeGold ? HIGH_REEL_CYCLES[c]! : NORMAL_REEL_CYCLES[c]!) * rows;
            const scrollTop = isSpinning && !reducedMotion ? computeReelScrollTop(localU, totalSteps) : 0;
            const anchorIdx = Math.floor(scrollTop);
            const speedNorm = isSpinning && !reducedMotion && localU < 0.82 ? Math.sin((localU / 0.82) * Math.PI) : 0;
            const startCol = settledColumnsRef.current[c] ?? grid.columns[c]!;

            for (let s = 0; s < sprites.length; s++) {
              const sp = sprites[s]!;
              const stripIdx = anchorIdx + (s - 1);
              const yRow = stripIdx - scrollTop;
              const symId = resolveReelStripSymbol(
                stripIdx,
                grid.columns[c]!,
                startCol,
                totalSteps,
                theme.symbolOrder,
                c,
              );
              const tex = symTexMap[symId] ?? symTexList[0]!;
              if (sp.texture !== tex) sp.texture = tex;
              const fit = 80 / Math.max(tex.width, tex.height);
              const isWinCell =
                isRevealed && won && stripIdx >= 0 && stripIdx < rows && grid.highlightedKeys.has(`${c}:${stripIdx}`);
              const pulse = isWinCell && !reducedMotion ? 1 + 0.08 * Math.sin(elapsedSec * 7) : 1;
              sp.scale.set(fit * pulse, fit * pulse * (1 + speedNorm * 0.14));
              sp.alpha = isSpinning ? 1 - speedNorm * 0.12 : isRevealed && won && !isWinCell ? 0.5 : 1;
              sp.y = topY + (yRow + 0.5) * CELL_H;
            }
          }

          if (phase === "won" && won) {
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

          // Integração do Rig 14D.2: idle -> gesture (no giro) -> 100% Ouro em prêmio alto -> retorno suave
          const targetSurge = isSpinning || (phase === "won" && won) ? 1 : 0;
          const lerpSpeed = reducedMotion ? 1 : Math.min(1, dtSec * 3.8);
          surgeMix += (targetSurge - surgeMix) * lerpSpeed;

          if (isSpinning && highPrizeGold) {
            goldMix = reducedMotion ? 1 : computeSpinGoldTransformProgress(p);
          } else if (phase === "won" && highPrizeGold) {
            goldMix = 1;
          } else {
            goldMix += (0 - goldMix) * (reducedMotion ? 1 : Math.min(1, dtSec * 3.2));
            if (goldMix < 0.01) goldMix = 0;
          }

          bgGold.alpha = goldMix;

          const bob = reducedMotion ? 0 : Math.sin(elapsedSec * 2.4) * 2.0;
          bullRoot.position.set(SCENE_W / 2, mascotAnchorY + bob);
          const winPump = phase === "won" && won && !reducedMotion ? Math.abs(Math.sin(elapsedSec * 9.5)) : 0;
          bullRoot.scale.set(
            reducedMotion ? 1 : 1 + surgeMix * 0.025 + winPump * 0.045,
            reducedMotion ? 1 : 1 + surgeMix * 0.03 + winPump * 0.055,
          );
          bullRoot.rotation = reducedMotion
            ? 0
            : phase === "won" && won
              ? Math.sin(elapsedSec * 6.5) * 0.03
              : Math.sin(elapsedSec * 1.8) * (0.012 + surgeMix * 0.018);

          // Brilho especular correndo sobre o mascote como luz de palco de cassino
          if (!reducedMotion) {
            const glintCycle = (elapsedSec * (isSpinning || (phase === "won" && won) ? 0.95 : 0.36)) % 1.8;
            if (glintCycle <= 1) {
              armorGlint.x = -140 + glintCycle * 280;
              armorGlint.alpha = Math.sin(glintCycle * Math.PI) * (0.45 + Math.max(surgeMix, goldMix) * 0.45);
            } else {
              armorGlint.alpha = 0;
            }
          } else {
            armorGlint.alpha = 0;
          }

          const useGesture = surgeMix >= 0.35;
          idleRig.node.visible = !useGesture;
          gestureRig.node.visible = useGesture;

          if (idleRig.node.visible) idleRig.deform(elapsedSec, surgeMix, reducedMotion);
          if (gestureRig.node.visible) gestureRig.deform(elapsedSec, surgeMix, reducedMotion);
          goldRig.deform(elapsedSec, Math.max(surgeMix, goldMix), reducedMotion);

          baseMask.clear();
          goldMask.clear();
          sweepLine.clear();
          if (goldMix <= 0.015) {
            basePoseGroup.visible = true;
            goldRig.node.visible = false;
            baseMask.rect(-230, -mascotHeightPx - 60, 460, mascotHeightPx + 80).fill(0xffffff);
          } else if (goldMix >= 0.985) {
            basePoseGroup.visible = false;
            goldRig.node.visible = true;
            goldMask.rect(-230, -mascotHeightPx - 60, 460, mascotHeightPx + 80).fill(0xffffff);
          } else {
            const splitY = -(mascotHeightPx + 14) * goldMix;
            basePoseGroup.visible = true;
            goldRig.node.visible = true;
            baseMask.rect(-230, -mascotHeightPx - 60, 460, Math.max(0, mascotHeightPx + 60 + splitY)).fill(0xffffff);
            goldMask.rect(-230, splitY, 460, Math.max(0, -splitY + 24)).fill(0xffffff);
            sweepLine.ellipse(0, splitY, 102, 4).fill({ color: 0xfef08a, alpha: 0.45 });
          }

          const forgeActiveGlow = (highPrizeGold && (isSpinning || phase === "won")) || (phase === "won" && won);
          forgeFrameGlow.alpha = forgeActiveGlow
            ? highPrizeGold
              ? 0.34 + goldMix * 0.5 + (reducedMotion ? 0 : Math.abs(Math.sin(elapsedSec * 9)) * 0.28)
              : 0.22 + (reducedMotion ? 0 : Math.abs(Math.sin(elapsedSec * 7)) * 0.18)
            : 0;

          if (phase === "won" && won && !wasWon) {
            winImpactSec = 0.6;
          }
          wasWon = phase === "won" && won;
          if (winImpactSec > 0) {
            winImpactSec = Math.max(0, winImpactSec - dtSec);
          }

          if (reducedMotion) {
            winFlashOverlay.alpha = 0;
            app.stage.position.set(0, 0);
          } else {
            const winAmbientGlow = phase === "won" && won ? 0.08 + Math.abs(Math.sin(elapsedSec * 5.2)) * 0.08 : 0;
            winFlashOverlay.alpha = winImpactSec > 0 ? Math.max(winAmbientGlow, (winImpactSec / 0.6) * 0.52) : winAmbientGlow;
            const shakeAmp =
              winImpactSec > 0
                ? (winImpactSec / 0.6) * (highPrizeGold ? 7.2 : 4.8)
                : isSpinning && highPrizeGold && goldMix > 0.72
                  ? (goldMix - 0.72) * 5.2
                  : 0;
            if (shakeAmp > 0.08) {
              app.stage.position.set(
                Math.sin(elapsedSec * 72) * shakeAmp,
                Math.cos(elapsedSec * 58) * shakeAmp * 0.72,
              );
            } else {
              app.stage.position.set(0, 0);
            }
          }

          const winRayBoost = phase === "won" && won ? 0.95 : 0;
          auraRays.rotation += reducedMotion ? 0 : dtSec * (0.28 + surgeMix * 1.1 + goldMix * 1.35 + winRayBoost);
          auraRays.alpha = 0.22 + surgeMix * 0.3 + goldMix * 0.38 + (phase === "won" && won ? 0.18 : 0);
          auraGlow.tint = goldMix > 0.35 || (phase === "won" && won) ? 0xf59e0b : 0x22c55e;
          auraGlow.alpha = 0.22 + surgeMix * 0.22 + goldMix * 0.36 + (phase === "won" && won ? 0.14 : 0);
          headerGem.scale.set(reducedMotion ? 1 : 1 + 0.06 * Math.sin(elapsedSec * 2.6));

          // Lâmpadas LED do gabinete em cascata (chase no giro / estrobo festivo na vitória)
          const bulbLen = marqueeBulbs.length;
          for (let b = 0; b < bulbLen; b += 1) {
            const bulb = marqueeBulbs[b]!;
            if (reducedMotion) {
              bulb.alpha = phase === "won" && won ? 0.95 : 0.45;
              bulb.scale.set(1);
            } else if (phase === "won" && won) {
              const wave = Math.sin(elapsedSec * 20 - b * 0.72);
              const lit = wave > -0.15 ? 1 : 0.25;
              bulb.alpha = lit;
              bulb.scale.set(wave > 0.3 ? 1.45 : 0.9);
              bulb.tint = b % 2 === 0 ? 0xfef08a : 0x34d399;
            } else if (isSpinning) {
              const chaseSpeed = highPrizeGold ? 16 : 11;
              const wave = Math.sin(elapsedSec * chaseSpeed - b * 0.65);
              bulb.alpha = wave > 0 ? 1 : 0.2;
              bulb.scale.set(wave > 0.45 ? 1.35 : 0.85);
              bulb.tint = highPrizeGold ? 0xfef08a : 0xfacc15;
            } else {
              const idleWave = 0.38 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(elapsedSec * 2.8 - b * 0.45), 2);
              bulb.alpha = idleWave;
              bulb.scale.set(0.9 + idleWave * 0.22);
              bulb.tint = 0xfde68a;
            }
          }

          const winBoost = won && isRevealed ? 1.85 : 0;
          const pSpeed = reducedMotion ? 0 : 1 + surgeMix * 1.5 + goldMix * 1.4 + winBoost;
          for (const pt of particles) {
            pt.y -= pt.vy * pSpeed * dtSec;
            if (pt.y < 60) pt.y = SCENE_H - 160;
            pt.gfx.x = pt.x + (reducedMotion ? 0 : Math.sin(elapsedSec * 1.4 + pt.phase) * pt.drift);
            pt.gfx.y = pt.y;
            pt.gfx.alpha = Math.min(1, pt.baseAlpha + Math.max(surgeMix, goldMix) * 0.32 + (won && isRevealed ? 0.25 : 0));
            pt.gfx.tint = goldMix > 0.35 || (won && isRevealed) ? 0xfde047 : 0x34d399;
          }

          const sorted = [...dtHistory].sort((a, b) => a - b);
          const avgMs = sorted.length > 0 ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 16.6;
          window.__obsidianBullOfficialMetrics = {
            webglActive: true,
            fpsAvg: Number((1000 / Math.max(1, avgMs)).toFixed(1)),
            drawFrames: frameCount,
            phase,
            goldMix: Number(goldMix.toFixed(3)),
            reelSpinActive: isSpinning,
          };
        });

        document.addEventListener("visibilitychange", onVisibility);
        app.ticker.start();
      } catch {
        if (!teardown.isDisposed()) propsRef.current.onFallbackRequired();
      }
    }

    void mount();
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      appInstance = null;
      teardown.dispose();
    };
  }, []);

  return <div ref={hostRef} data-testid="obsidian-official-pixi-stage" className="h-full w-full" />;
}
