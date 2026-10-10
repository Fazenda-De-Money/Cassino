"use client";

import { useEffect, useRef } from "react";
import type { Graphics as PixiGraphics, Sprite as PixiSprite, Texture as PixiTexture } from "pixi.js";
import type { BullGameVisualPhase } from "@/components/obsidian-bull/ObsidianBullOfficialPixiCanvas";
import { buildAuraRays } from "@/components/obsidian-bull/pixi-scene-draw";
import {
  TIGER_SYMBOL_ORDER,
  TIGER_SYMBOLS,
  type Tiger3x3Columns,
  type TigerCell,
  type TigerGridSnapshot,
  type TigerSymbolId,
} from "@/lib/fortune-tiger/engine";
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
  buildTigerCabinetFrame,
  buildTigerConsoleApron,
  buildTigerReelShade,
  CELL_H,
  drawTigerLockedCells,
  drawTigerPaylines,
  REEL_ROWS,
  REEL_TOP_Y,
  REEL_W,
  REEL_X,
  SCENE_H,
  SCENE_W,
} from "./tiger-pixi-draw";

export interface ImperialTigerPixiCanvasProps {
  readonly grid: TigerGridSnapshot;
  readonly won: boolean;
  readonly phase: BullGameVisualPhase;
  readonly highPrizeGold: boolean;
  readonly x10Active: boolean;
  readonly respinActive: boolean;
  readonly respinTargetSymbol: TigerSymbolId | null;
  readonly respinPrevLockedKeys: readonly string[];
  readonly respinLockedKeys: readonly string[];
  readonly respinNewlyLockedKeys: readonly string[];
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

export interface ImperialTigerMetrics {
  webglActive: boolean;
  fpsAvg: number;
  drawFrames: number;
  phase: BullGameVisualPhase;
  goldMix: number;
  respinActive: boolean;
  x10Active: boolean;
}

declare global {
  interface Window {
    __imperialTigerMetrics?: ImperialTigerMetrics;
  }
}

const NORMAL_STOP_PROGRESS = [0.62, 0.80, 0.98] as const;
const NORMAL_REEL_CYCLES = [7, 10, 13] as const;
const HIGH_STOP_PROGRESS = [0.72, 0.86, 0.98] as const;
const HIGH_REEL_CYCLES = [12, 16, 20] as const;
const MESH_SEGS = 6;
const TIGER_HEIGHT_PX = 282;
const TIGER_ANCHOR_Y = 330;

interface TigerMeshPose {
  node: InstanceType<typeof import("pixi.js").Container>;
  deform: (elapsedSec: number, surge: number, reduced: boolean) => void;
}

function createTigerMeshNode(
  PIXI: typeof import("pixi.js"),
  tex: PixiTexture,
  targetHeightPx: number,
): TigerMeshPose {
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
      const breath = Math.sin(elapsedSec * 2.5);
      const sway = Math.sin(elapsedSec * 1.5);
      const denom = MESH_SEGS - 1;
      for (let row = 0; row < MESH_SEGS; row++) {
        const normY = row / denom;
        const headWeight = Math.max(0, 1 - normY * 2.1);
        const torsoWeight = Math.sin(normY * Math.PI) * 0.85;
        for (let col = 0; col < MESH_SEGS; col++) {
          const normX = col / denom;
          const idx = (row * MESH_SEGS + col) * 2;
          const dx =
            (normX - 0.5) * safeW * (breath * 0.026 + surge * 0.034) * torsoWeight +
            (headWeight * sway * (4.0 + surge * 3.2)) / scale;
          const dy = -(1 - normY) * safeH * (breath * 0.032 + surge * 0.026);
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
      const breath = Math.sin(elapsedSec * 2.5) * 0.02;
      sp.scale.set(scale * (1 - breath * 0.4 + surge * 0.025), scale * (1 + breath + surge * 0.02));
      sp.rotation = Math.sin(elapsedSec * 1.5) * 0.016;
    };
    return { node: sp, deform };
  }
}

export function ImperialTigerPixiCanvas(props: ImperialTigerPixiCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  const settledColumnsRef = useRef<Tiger3x3Columns>(props.grid.columns);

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
          backgroundColor: 0x160406,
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
      } catch {
        if (!teardown.isDisposed()) propsRef.current.onFallbackRequired();
        return;
      }

      try {
        const [baseBgTex, goldBgTex, idleTex, gestureTex, goldTex, ...symTexList] = await Promise.all([
          loadLocalPixiTexture(PIXI, "/art/imperial-tiger/backdrop.webp"),
          loadLocalPixiTexture(PIXI, "/art/imperial-tiger/backdrop-gold.webp"),
          loadLocalPixiTexture(PIXI, "/art/imperial-tiger/idle.webp"),
          loadLocalPixiTexture(PIXI, "/art/imperial-tiger/gesture.webp"),
          loadLocalPixiTexture(PIXI, "/art/imperial-tiger/golden.webp"),
          ...TIGER_SYMBOLS.map((s) => loadLocalPixiTexture(PIXI, s.webpSrc)),
        ]);
        if (teardown.isDisposed() || !host) return;

        const symTexMap: Record<string, PixiTexture> = {};
        TIGER_SYMBOLS.forEach((s, i) => {
          symTexMap[s.id] = symTexList[i]!;
        });

        app.canvas.setAttribute("data-testid", "imperial-tiger-pixi-canvas");
        app.canvas.setAttribute("aria-label", `Tigre Imperial 3×3 WebGL · ${propsRef.current.accessibleText}`);
        app.canvas.dataset.webglActive = "true";
        app.canvas.style.width = "100%";
        app.canvas.style.height = "100%";
        app.canvas.style.display = "block";
        host.replaceChildren(app.canvas);

        // Camada 0: Santuário Carmesim & Ouro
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
          gfx.tint = i % 2 === 0 ? 0xfde047 : 0x34d399;
          gfx.blendMode = "add";
          const x = 24 + ((i * 53) % (SCENE_W - 48));
          const y = 76 + ((i * 97) % (SCENE_H - 180));
          gfx.position.set(x, y);
          particlesLayer.addChild(gfx);
          particles.push({
            gfx,
            x,
            y,
            vy: 16 + (i % 6) * 7,
            drift: 9 + (i % 4) * 3.5,
            phase: i * 0.7,
            baseAlpha: 0.34 + (i % 4) * 0.14,
          });
        }
        app.stage.addChild(particlesLayer);

        // Camada 1 (atrás do telhado do gabinete): Aura + Tigre Imperial assentado em y = 330
        const auraRays = buildAuraRays(PIXI, 0xfacc15, 0x10b981);
        auraRays.position.set(216, 175);
        app.stage.addChild(auraRays);

        const auraGlow = new PIXI.Graphics()
          .ellipse(216, 185, 134, 118)
          .fill({ color: 0xffffff, alpha: 0.24 });
        auraGlow.blendMode = "add";
        auraGlow.tint = 0xf59e0b;
        app.stage.addChild(auraGlow);

        const tigerRoot = new PIXI.Container();
        tigerRoot.position.set(SCENE_W / 2, TIGER_ANCHOR_Y);

        const basePoseGroup = new PIXI.Container();
        const idleRig = createTigerMeshNode(PIXI, idleTex, TIGER_HEIGHT_PX);
        const gestureRig = createTigerMeshNode(PIXI, gestureTex, TIGER_HEIGHT_PX + 10);
        const goldRig = createTigerMeshNode(PIXI, goldTex, TIGER_HEIGHT_PX + 14);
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
          .moveTo(-18, -TIGER_HEIGHT_PX - 10)
          .lineTo(14, -TIGER_HEIGHT_PX - 10)
          .lineTo(-42, 10)
          .lineTo(-74, 10)
          .closePath()
          .fill({ color: 0xfef9c3, alpha: 0.28 });
        armorGlint.blendMode = "add";
        armorGlint.alpha = 0;

        tigerRoot.addChild(basePoseGroup, goldRig.node, baseMask, goldMask, sweepLine, armorGlint);
        app.stage.addChild(tigerRoot);

        // Camada 2 (sobrepõe a base do Tigre em y=292..330): Gabinete 3×3 + Rolos + Sombra + Paylines
        const forgeFrameGlow = new PIXI.Graphics()
          .roundRect(14, 306, 404, 366, 22)
          .stroke({ width: 8, color: 0xfde047, alpha: 0.78 });
        forgeFrameGlow.blendMode = "add";
        forgeFrameGlow.alpha = 0;
        app.stage.addChild(forgeFrameGlow);

        const { paylineOrbs, x10Badge, x10Halo, marqueeBulbs } = buildTigerCabinetFrame(PIXI, app.stage);

        // Sprites dos rolos mascarados por coluna (gira normal) e por célula (gira suave no Respin)
        const reelSprites: PixiSprite[][] = [];
        for (let c = 0; c < 3; c++) {
          const mask = new PIXI.Graphics().rect(REEL_X[c]!, REEL_TOP_Y, REEL_W, REEL_ROWS * CELL_H).fill(0xffffff);
          app.stage.addChild(mask);
          const colContainer = new PIXI.Container();
          colContainer.mask = mask;
          const sprites: PixiSprite[] = [];
          for (let s = 0; s < REEL_ROWS + 2; s++) {
            const sp = new PIXI.Sprite(symTexList[0]!);
            sp.anchor.set(0.5);
            sp.position.set(REEL_X[c]! + REEL_W / 2, REEL_TOP_Y + (s - 0.5) * CELL_H);
            colContainer.addChild(sp);
            sprites.push(sp);
          }
          app.stage.addChild(colContainer);
          reelSprites.push(sprites);
        }

        // Camada específica do modo Respin: 9 células individuais com fita vertical isolada (células travadas fixas + livres rolando)
        const respinLayer = new PIXI.Container();
        respinLayer.visible = false;
        const respinCellSprites: [PixiSprite, PixiSprite][][] = [];
        for (let c = 0; c < 3; c++) {
          const colArr: [PixiSprite, PixiSprite][] = [];
          for (let r = 0; r < 3; r++) {
            const cellMask = new PIXI.Graphics()
              .rect(REEL_X[c]!, REEL_TOP_Y + r * CELL_H, REEL_W, CELL_H)
              .fill(0xffffff);
            respinLayer.addChild(cellMask);
            const cellBox = new PIXI.Container();
            cellBox.mask = cellMask;
            const sCur = new PIXI.Sprite(symTexList[0]!);
            const sNext = new PIXI.Sprite(symTexList[0]!);
            sCur.anchor.set(0.5);
            sNext.anchor.set(0.5);
            sCur.x = REEL_X[c]! + REEL_W / 2;
            sNext.x = REEL_X[c]! + REEL_W / 2;
            cellBox.addChild(sCur, sNext);
            respinLayer.addChild(cellBox);
            colArr.push([sCur, sNext]);
          }
          respinCellSprites.push(colArr);
        }
        app.stage.addChild(respinLayer);

        buildTigerReelShade(PIXI, app.stage);
        const lockedGfx = new PIXI.Graphics();
        const paylinesGfx = new PIXI.Graphics();
        app.stage.addChild(lockedGfx, paylinesGfx);

        buildTigerConsoleApron(PIXI, app.stage);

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

          const {
            grid,
            won,
            phase,
            highPrizeGold,
            x10Active,
            respinActive,
            respinTargetSymbol,
            respinPrevLockedKeys,
            respinLockedKeys,
            respinNewlyLockedKeys,
            progress,
            reducedMotion,
            accessibleText,
          } = propsRef.current;

          const isSpinning = phase === "spinning";
          const isRevealed = phase === "won" || phase === "lost";
          const p = Math.max(0, Math.min(1, progress));

          if (app.canvas.getAttribute("aria-label") !== `Tigre Imperial 3×3 WebGL · ${accessibleText}`) {
            app.canvas.setAttribute("aria-label", `Tigre Imperial 3×3 WebGL · ${accessibleText}`);
          }

          if (respinActive) {
            respinLayer.visible = true;
            for (const sprites of reelSprites) {
              for (const sp of sprites) sp.visible = false;
            }
            const prevLockedSet = new Set(respinPrevLockedKeys);
            const targetSym = respinTargetSymbol ?? "gold_ingot";

            for (let c = 0; c < 3; c++) {
              for (let r = 0; r < 3; r++) {
                const key = `${c}:${r}`;
                const [s0, s1] = respinCellSprites[c]![r]!;
                const cellCenterY = REEL_TOP_Y + r * CELL_H + CELL_H / 2;
                const finalSym: TigerCell = grid.columns[c]![r] ?? null;
                const isPrevLocked = prevLockedSet.has(key);

                if (isPrevLocked || !isSpinning || reducedMotion) {
                  s1.visible = false;
                  if (finalSym) {
                    const tex = symTexMap[finalSym] ?? symTexList[0]!;
                    if (s0.texture !== tex) s0.texture = tex;
                    const fit = 84 / Math.max(tex.width, tex.height);
                    const isWinCell = isRevealed && won && grid.highlightedKeys.has(key);
                    const pulse = isWinCell && !reducedMotion ? 1 + 0.08 * Math.sin(elapsedSec * 7) : 1;
                    s0.visible = true;
                    s0.scale.set(fit * pulse);
                    s0.alpha = isRevealed && won && !isWinCell ? 0.48 : 1;
                    s0.y = cellCenterY;
                  } else {
                    s0.visible = false;
                  }
                } else {
                  // Célula livre em giro contínuo no Respin: fita vertical determinística assenta suavemente em finalSym (ou vazio)
                  const cellDelay = (c * 3 + r) * 0.03;
                  const cellU = Math.max(0, Math.min(1, (p - cellDelay) / (1 - cellDelay)));
                  const totalSteps = 6;
                  const scrollTop = computeReelScrollTop(cellU, totalSteps);
                  const anchorIdx = Math.floor(scrollTop);
                  const cyclePattern: readonly TigerCell[] = [
                    finalSym,
                    null,
                    targetSym,
                    "tiger_wild",
                    null,
                    targetSym,
                    null,
                  ];
                  const resolveCellAt = (idx: number): TigerCell => {
                    if (idx === 0) return finalSym;
                    return cyclePattern[((idx % cyclePattern.length) + cyclePattern.length) % cyclePattern.length] ?? null;
                  };
                  const pair = [s0, s1] as const;
                  for (let k = 0; k < 2; k++) {
                    const sp = pair[k]!;
                    const stripIdx = anchorIdx + k;
                    const symAt = resolveCellAt(stripIdx);
                    const yOffset = (stripIdx - scrollTop) * CELL_H;
                    if (!symAt) {
                      sp.visible = false;
                    } else {
                      const tex = symTexMap[symAt] ?? symTexList[0]!;
                      if (sp.texture !== tex) sp.texture = tex;
                      const fit = 84 / Math.max(tex.width, tex.height);
                      sp.visible = true;
                      sp.scale.set(fit, fit * 1.06);
                      sp.alpha = 0.96;
                      sp.y = cellCenterY + yOffset;
                    }
                  }
                }
              }
            }
          } else {
            respinLayer.visible = false;
            // Fita física contínua nos 3 cilindros 3×3: zero teleporte ao parar
            for (let c = 0; c < 3; c++) {
              const sprites = reelSprites[c]!;
              const stopAt = highPrizeGold ? HIGH_STOP_PROGRESS[c]! : NORMAL_STOP_PROGRESS[c]!;
              const localU = isSpinning && !reducedMotion ? Math.min(1, p / stopAt) : 1;
              const totalSteps = (highPrizeGold ? HIGH_REEL_CYCLES[c]! : NORMAL_REEL_CYCLES[c]!) * REEL_ROWS;
              const scrollTop = isSpinning && !reducedMotion ? computeReelScrollTop(localU, totalSteps) : 0;
              const anchorIdx = Math.floor(scrollTop);
              const speedNorm = isSpinning && !reducedMotion && localU < 0.82 ? Math.sin((localU / 0.82) * Math.PI) : 0;
              const targetCol = grid.columns[c]!.map((sym) => sym ?? TIGER_SYMBOL_ORDER[0]!);
              const startCol = (settledColumnsRef.current[c] ?? grid.columns[c]!).map((sym) => sym ?? TIGER_SYMBOL_ORDER[0]!);

              for (let s = 0; s < sprites.length; s++) {
                const sp = sprites[s]!;
                sp.visible = true;
                const stripIdx = anchorIdx + (s - 1);
                const yRow = stripIdx - scrollTop;
                const symId = resolveReelStripSymbol(stripIdx, targetCol, startCol, totalSteps, TIGER_SYMBOL_ORDER, c);
                const tex = symTexMap[symId] ?? symTexList[0]!;
                if (sp.texture !== tex) sp.texture = tex;
                const fit = 84 / Math.max(tex.width, tex.height);
                const isWinCell =
                  isRevealed && won && stripIdx >= 0 && stripIdx < REEL_ROWS && grid.highlightedKeys.has(`${c}:${stripIdx}`);
                const pulse = isWinCell && !reducedMotion ? 1 + 0.08 * Math.sin(elapsedSec * 7) : 1;
                sp.scale.set(fit * pulse, fit * pulse * (1 + speedNorm * 0.14));
                sp.alpha = isSpinning ? 1 - speedNorm * 0.12 : isRevealed && won && !isWinCell ? 0.48 : 1;
                sp.y = REEL_TOP_Y + (yRow + 0.5) * CELL_H;
              }
            }
          }

          drawTigerLockedCells(
            lockedGfx,
            respinActive ? respinLockedKeys : [],
            respinActive ? respinNewlyLockedKeys : [],
            reducedMotion ? 0 : Math.sin(elapsedSec * 8),
          );

          if (phase === "won" && won) {
            drawTigerPaylines(paylinesGfx, grid.winningLines, reducedMotion ? 0 : Math.sin(elapsedSec * 6));
            paylineOrbs.forEach((orb, idx) => {
              const lineNum = Math.floor(idx / 2) + 1;
              const active = grid.winningLines.includes(lineNum);
              orb.scale.set(active ? 1.24 : 0.94);
              orb.alpha = active ? 1 : 0.52;
            });
          } else {
            paylinesGfx.clear();
            paylineOrbs.forEach((orb) => {
              orb.scale.set(1);
              orb.alpha = isSpinning ? 0.72 : 0.96;
            });
          }

          // Animação do Tigre no topo
          const targetSurge = isSpinning || (phase === "won" && won) ? 1 : 0;
          const lerpSpeed = reducedMotion ? 1 : Math.min(1, dtSec * 3.8);
          surgeMix += (targetSurge - surgeMix) * lerpSpeed;

          if (highPrizeGold && (isSpinning || phase === "won")) {
            goldMix = respinActive || phase === "won" || reducedMotion ? 1 : computeSpinGoldTransformProgress(p);
          } else {
            goldMix += (0 - goldMix) * (reducedMotion ? 1 : Math.min(1, dtSec * 3.2));
            if (goldMix < 0.01) goldMix = 0;
          }

          bgGold.alpha = goldMix;

          const bob = reducedMotion ? 0 : Math.sin(elapsedSec * 2.5) * 2.0;
          tigerRoot.position.set(SCENE_W / 2, TIGER_ANCHOR_Y + bob);
          const winPump = phase === "won" && won && !reducedMotion ? Math.abs(Math.sin(elapsedSec * 9.5)) : 0;
          tigerRoot.scale.set(
            reducedMotion ? 1 : 1 + surgeMix * 0.025 + winPump * 0.045,
            reducedMotion ? 1 : 1 + surgeMix * 0.03 + winPump * 0.055,
          );
          tigerRoot.rotation = reducedMotion
            ? 0
            : phase === "won" && won
              ? Math.sin(elapsedSec * 6.5) * 0.03
              : Math.sin(elapsedSec * 1.8) * (0.012 + surgeMix * 0.018);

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
            baseMask.rect(-230, -TIGER_HEIGHT_PX - 60, 460, TIGER_HEIGHT_PX + 80).fill(0xffffff);
          } else if (goldMix >= 0.985) {
            basePoseGroup.visible = false;
            goldRig.node.visible = true;
            goldMask.rect(-230, -TIGER_HEIGHT_PX - 60, 460, TIGER_HEIGHT_PX + 80).fill(0xffffff);
          } else {
            const splitY = -(TIGER_HEIGHT_PX + 14) * goldMix;
            basePoseGroup.visible = true;
            goldRig.node.visible = true;
            baseMask.rect(-230, -TIGER_HEIGHT_PX - 60, 460, Math.max(0, TIGER_HEIGHT_PX + 60 + splitY)).fill(0xffffff);
            goldMask.rect(-230, splitY, 460, Math.max(0, -splitY + 24)).fill(0xffffff);
            sweepLine.ellipse(0, splitY, 102, 4).fill({ color: 0xfef08a, alpha: 0.45 });
          }

          // Medalhão ×10 pulsa e explode quando todas as 9 células ganham
          const x10Lit = x10Active && phase === "won";
          x10Badge.scale.set(
            x10Lit
              ? reducedMotion
                ? 1.24
                : 1.24 + Math.abs(Math.sin(elapsedSec * 9)) * 0.16
              : reducedMotion
                ? 1
                : 1 + 0.04 * Math.sin(elapsedSec * 2.6),
          );
          x10Halo.alpha = x10Lit ? (reducedMotion ? 0.75 : 0.65 + Math.abs(Math.sin(elapsedSec * 8)) * 0.35) : 0;

          const forgeGlowActive = (highPrizeGold && (isSpinning || phase === "won")) || (phase === "won" && won);
          forgeFrameGlow.alpha = forgeGlowActive
            ? highPrizeGold
              ? 0.34 + goldMix * 0.5 + (reducedMotion ? 0 : Math.abs(Math.sin(elapsedSec * 9)) * 0.28)
              : 0.22 + (reducedMotion ? 0 : Math.abs(Math.sin(elapsedSec * 7)) * 0.18)
            : 0;

          if (phase === "won" && won && !wasWon) winImpactSec = 0.6;
          wasWon = phase === "won" && won;
          if (winImpactSec > 0) winImpactSec = Math.max(0, winImpactSec - dtSec);

          if (reducedMotion) {
            winFlashOverlay.alpha = 0;
            app.stage.position.set(0, 0);
          } else {
            const winAmbientGlow = phase === "won" && won ? 0.08 + Math.abs(Math.sin(elapsedSec * 5.2)) * 0.08 : 0;
            winFlashOverlay.alpha = winImpactSec > 0 ? Math.max(winAmbientGlow, (winImpactSec / 0.6) * 0.52) : winAmbientGlow;
            const shakeAmp =
              winImpactSec > 0
                ? (winImpactSec / 0.6) * (highPrizeGold || x10Active ? 7.2 : 4.8)
                : isSpinning && highPrizeGold && goldMix > 0.72
                  ? (goldMix - 0.72) * 4.5
                  : 0;
            if (shakeAmp > 0.08) {
              app.stage.position.set(Math.sin(elapsedSec * 72) * shakeAmp, Math.cos(elapsedSec * 58) * shakeAmp * 0.72);
            } else {
              app.stage.position.set(0, 0);
            }
          }

          auraRays.rotation += reducedMotion ? 0 : dtSec * (0.28 + surgeMix * 1.1 + goldMix * 1.35 + (phase === "won" && won ? 0.95 : 0));
          auraRays.alpha = 0.22 + surgeMix * 0.3 + goldMix * 0.38 + (phase === "won" && won ? 0.18 : 0);
          auraGlow.tint = goldMix > 0.35 || (phase === "won" && won) ? 0xfacc15 : 0xf59e0b;
          auraGlow.alpha = 0.22 + surgeMix * 0.22 + goldMix * 0.36 + (phase === "won" && won ? 0.14 : 0);

          for (let b = 0; b < marqueeBulbs.length; b += 1) {
            const bulb = marqueeBulbs[b]!;
            if (reducedMotion) {
              bulb.alpha = phase === "won" && won ? 0.95 : 0.45;
              bulb.scale.set(1);
            } else if (phase === "won" && won) {
              const wave = Math.sin(elapsedSec * 20 - b * 0.72);
              bulb.alpha = wave > -0.15 ? 1 : 0.25;
              bulb.scale.set(wave > 0.3 ? 1.45 : 0.9);
              bulb.tint = b % 2 === 0 ? 0xfef08a : 0xf87171;
            } else if (isSpinning) {
              const wave = Math.sin(elapsedSec * (highPrizeGold ? 16 : 11) - b * 0.65);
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

          const pSpeed = reducedMotion ? 0 : 1 + surgeMix * 1.5 + goldMix * 1.4 + (won && isRevealed ? 1.85 : 0);
          for (const pt of particles) {
            pt.y -= pt.vy * pSpeed * dtSec;
            if (pt.y < 60) pt.y = SCENE_H - 160;
            pt.gfx.x = pt.x + (reducedMotion ? 0 : Math.sin(elapsedSec * 1.4 + pt.phase) * pt.drift);
            pt.gfx.y = pt.y;
            pt.gfx.alpha = Math.min(1, pt.baseAlpha + Math.max(surgeMix, goldMix) * 0.32 + (won && isRevealed ? 0.25 : 0));
            pt.gfx.tint = goldMix > 0.35 || (won && isRevealed) ? 0xfde047 : 0xfbbf24;
          }

          const sorted = [...dtHistory].sort((a, b) => a - b);
          const avgMs = sorted.length > 0 ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 16.6;
          window.__imperialTigerMetrics = {
            webglActive: true,
            fpsAvg: Number((1000 / Math.max(1, avgMs)).toFixed(1)),
            drawFrames: frameCount,
            phase,
            goldMix: Number(goldMix.toFixed(3)),
            respinActive,
            x10Active,
          };
        });

        app.ticker.start();
      } catch {
        if (!teardown.isDisposed()) propsRef.current.onFallbackRequired();
      }
    }

    void mount();
    return () => {
      teardown.dispose();
    };
  }, []);

  return <div ref={hostRef} data-testid="imperial-tiger-pixi-stage" className="h-full w-full" />;
}
