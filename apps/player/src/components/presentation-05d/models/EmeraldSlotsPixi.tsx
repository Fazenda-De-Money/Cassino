"use client";

import { useCallback, useEffect, useRef } from "react";
import type { Graphics as PixiGraphics, Sprite as PixiSprite, Texture as PixiTexture } from "pixi.js";
import { easeOutCubic } from "@/lib/motion/motion-tokens";
import type { SlotSymbol, VisualPresentationState } from "@/lib/presentation/event-book-types";
import {
  attachContextLossHandlers,
  createPixiTeardownController,
  hasWebGlRuntimeApi,
  loadLocalPixiTexture,
  resolvePixiRuntimeConfig,
} from "@/lib/renderer/pixi-lifecycle";
import type { FallbackReason } from "@/lib/presentation/use-presentation-controller";
import {
  SLOT_REEL_STOP_AT,
  SLOT_SYMBOL_RING,
  type EmeraldSlotsVisualProps,
} from "./EmeraldSlotsSvg";

export interface EmeraldSlotsPixiProps extends EmeraldSlotsVisualProps {
  onFallbackRequired: (reason: Exclude<FallbackReason, null>) => void;
  onGpuStats?: (textures: number, tickers: number) => void;
}

const SLOTS_ATLAS_URL = "/art/emerald/stage/slots-atlas-25d.webp";
const ATLAS_RECTS: Record<SlotSymbol | "cylinderShade", readonly [number, number, number, number]> = {
  CHERRY: [0, 0, 192, 192],
  LEMON: [192, 0, 192, 192],
  BAR: [384, 0, 192, 192],
  BELL: [0, 192, 192, 192],
  DIAMOND: [192, 192, 192, 192],
  SEVEN: [384, 192, 192, 192],
  cylinderShade: [0, 384, 576, 128],
};

const PAYLINE_Y = 93;
const TILE_PITCH = 88;
const SLOT_OFFSETS = [-1, 0, 1, 2] as const;

export function EmeraldSlotsPixi({
  symbols,
  targets,
  ruleId,
  won,
  visualState,
  progress,
  subscribeProgress,
  reducedMotion,
  accessibleText,
  onFallbackRequired,
  onGpuStats,
}: EmeraldSlotsPixiProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const reelSpritesRef = useRef<PixiSprite[][]>([]);
  const reelFramesRef = useRef<PixiGraphics[]>([]);
  const symbolTexRef = useRef<Record<SlotSymbol, PixiTexture> | null>(null);
  const fallbackRef = useRef(onFallbackRequired);
  const gpuStatsRef = useRef(onGpuStats);
  const accessibleTextRef = useRef(accessibleText);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const appRef = useRef<{ renderer: { render: (stage: unknown) => void }; stage: unknown } | null>(null);
  const disposedRef = useRef(false);
  const latestStateRef = useRef({ symbols, targets, visualState, progress, reducedMotion });

  useEffect(() => {
    fallbackRef.current = onFallbackRequired;
    gpuStatsRef.current = onGpuStats;
    latestStateRef.current = { symbols, targets, visualState, progress, reducedMotion };
  }, [onFallbackRequired, onGpuStats, progress, reducedMotion, symbols, targets, visualState]);

  useEffect(() => {
    accessibleTextRef.current = accessibleText;
    if (canvasRef.current) {
      canvasRef.current.setAttribute("aria-label", `Cilindros 3x1 WebGL · ${accessibleText}`);
    }
  }, [accessibleText]);

  const applyReelPose = useCallback(
    (
      curSymbols: readonly [SlotSymbol, SlotSymbol, SlotSymbol],
      curTargets: readonly string[],
      curState: VisualPresentationState,
      curProgress: number,
      curReduced: boolean,
    ) => {
      const texMap = symbolTexRef.current;
      if (!texMap || reelSpritesRef.current.length === 0) return;

      const revealedNow = curState === "REVEALING" || curState === "COMPLETED";
      const safeP = Number.isFinite(curProgress) ? Math.min(1, Math.max(0, curProgress)) : 0;

      for (let i = 0; i < 3; i++) {
        const targetSymbol = curSymbols[i] ?? "DIAMOND";
        const idx = SLOT_SYMBOL_RING.indexOf(targetSymbol);
        const targetIdx = idx >= 0 ? idx : 0;
        const stopAt = SLOT_REEL_STOP_AT[i] ?? 1;
        const activeSpin = (curState === "PLAYING" || curState === "PAUSED") && !curReduced;
        const localP = activeSpin ? Math.min(1, safeP / stopAt) : 1;
        const settled = revealedNow || curReduced || (activeSpin && localP >= 1);
        const totalSteps = 14 + i * 5;
        const rawFloat = activeSpin && !settled ? (1 - easeOutCubic(localP)) * totalSteps : 0;
        const settleOvershoot =
          activeSpin && localP > 0.88 && localP < 1
            ? Math.sin(((localP - 0.88) / 0.12) * Math.PI) * 0.08
            : 0;
        const floatPos = rawFloat + settleOvershoot;
        const baseIdx = Math.floor(floatPos);
        const frac = floatPos - baseIdx;

        const sprites = reelSpritesRef.current[i] ?? [];
        for (let s = 0; s < SLOT_OFFSETS.length; s++) {
          const sprite = sprites[s];
          if (!sprite) continue;
          const slotOffset = SLOT_OFFSETS[s]!;
          const ringLen = SLOT_SYMBOL_RING.length;
          const ringIdx = ((targetIdx + baseIdx + slotOffset) % ringLen + ringLen) % ringLen;
          sprite.texture = texMap[SLOT_SYMBOL_RING[ringIdx]!]!;
          sprite.y = PAYLINE_Y + (slotOffset - frac) * TILE_PITCH;
        }

        const frame = reelFramesRef.current[i];
        if (frame) {
          const highlighted = revealedNow && curTargets.includes(`reel:${i}`);
          frame.tint = highlighted ? 0xe5b54d : settled && curState === "PLAYING" ? 0x16b364 : 0x363c52;
        }
      }
    },
    [],
  );

  const renderFrame = useCallback(() => {
    const app = appRef.current;
    if (!app || disposedRef.current) return;
    if (typeof document !== "undefined" && document.hidden) return;
    app.renderer.render(app.stage);
  }, []);

  const revealed = visualState === "REVEALING" || visualState === "COMPLETED";

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;
    if (!hasWebGlRuntimeApi()) {
      fallbackRef.current("webgl_unavailable");
      return;
    }

    const controller = createPixiTeardownController();
    disposedRef.current = false;
    let ro: ResizeObserver | null = null;
    const onVisibility = () => {
      if (!document.hidden) renderFrame();
    };

    async function mount() {
      let PIXI: typeof import("pixi.js");
      let app: InstanceType<typeof import("pixi.js").Application>;
      try {
        [PIXI] = await Promise.all([import("pixi.js"), import("pixi.js/unsafe-eval")]);
        if (controller.isDisposed() || !container) return;

        const cfg = resolvePixiRuntimeConfig({ maxFps: 60 });
        app = new PIXI.Application();
        await app.init({
          width: 360,
          height: 186,
          backgroundAlpha: 0,
          autoStart: false,
          antialias: cfg.antialias,
          resolution: cfg.resolution,
          autoDensity: true,
          preference: cfg.preference,
          powerPreference: cfg.powerPreference,
        });
        app.ticker.maxFPS = cfg.maxFps;
        app.ticker.stop();

        const detach = attachContextLossHandlers(app.canvas, () => {
          fallbackRef.current("webgl_context_lost");
        });
        if (!controller.registerApp(app, detach)) return;
      } catch {
        if (!controller.isDisposed()) fallbackRef.current("webgl_unavailable");
        return;
      }

      try {
        const baseTex = await loadLocalPixiTexture(PIXI, SLOTS_ATLAS_URL);
        if (controller.isDisposed() || !container) return;

        const texMap = {} as Record<SlotSymbol, PixiTexture>;
        for (const sym of SLOT_SYMBOL_RING) {
          const [rx, ry, rw, rh] = ATLAS_RECTS[sym];
          texMap[sym] = new PIXI.Texture({
            source: baseTex.source,
            frame: new PIXI.Rectangle(rx, ry, rw, rh),
          });
        }
        const [sx, sy, sw, sh] = ATLAS_RECTS.cylinderShade;
        const shadeTex = new PIXI.Texture({
          source: baseTex.source,
          frame: new PIXI.Rectangle(sx, sy, sw, sh),
        });
        symbolTexRef.current = texMap;

        appRef.current = app as unknown as { renderer: { render: (stage: unknown) => void }; stage: unknown };
        canvasRef.current = app.canvas;
        app.canvas.setAttribute("data-testid", "slots-pixi-canvas");
        app.canvas.setAttribute("aria-label", `Cilindros 3x1 WebGL · ${accessibleTextRef.current}`);
        app.canvas.dataset.webglActive = "true";
        app.canvas.style.width = "100%";
        app.canvas.style.maxWidth = "360px";
        app.canvas.style.height = "auto";
        container.replaceChildren(app.canvas);

        const housing = new PIXI.Graphics();
        housing.roundRect(4, 4, 352, 178, 16).fill(0x11141c).stroke({ width: 2.2, color: 0xe5b54d });
        housing.roundRect(10, 10, 340, 166, 12).stroke({ width: 1, color: 0x363c52 });
        for (let i = 0; i < 3; i++) {
          housing.roundRect(18 + i * 112, 20, 100, 146, 10).fill(0x0c0f16);
        }
        app.stage.addChild(housing);

        const reelMask = new PIXI.Graphics();
        reelMask.rect(16, 20, 328, 146).fill(0xffffff);
        app.stage.addChild(reelMask);

        const reelsContainer = new PIXI.Container();
        reelsContainer.mask = reelMask;
        reelSpritesRef.current = [];
        reelFramesRef.current = [];

        for (let i = 0; i < 3; i++) {
          const rx = 68 + i * 112;
          const strip: PixiSprite[] = [];
          for (let s = 0; s < SLOT_OFFSETS.length; s++) {
            const sp = new PIXI.Sprite(texMap.DIAMOND);
            sp.anchor.set(0.5);
            sp.width = 84;
            sp.height = 84;
            sp.x = rx;
            sp.y = PAYLINE_Y;
            reelsContainer.addChild(sp);
            strip.push(sp);
          }
          reelSpritesRef.current.push(strip);

          const shade = new PIXI.Sprite(shadeTex);
          shade.x = 18 + i * 112;
          shade.y = 20;
          shade.width = 100;
          shade.height = 146;
          reelsContainer.addChild(shade);
        }
        app.stage.addChild(reelsContainer);

        const overlay = new PIXI.Graphics();
        overlay.rect(14, PAYLINE_Y - 1, 332, 2).fill({ color: 0xe5b54d, alpha: 0.48 });
        overlay.poly([8, PAYLINE_Y - 6, 16, PAYLINE_Y, 8, PAYLINE_Y + 6]).fill(0xe5b54d);
        overlay.poly([352, PAYLINE_Y - 6, 344, PAYLINE_Y, 352, PAYLINE_Y + 6]).fill(0xe5b54d);
        app.stage.addChild(overlay);

        for (let i = 0; i < 3; i++) {
          const frame = new PIXI.Graphics();
          frame.roundRect(18 + i * 112, 20, 100, 146, 10).stroke({ width: 2.4, color: 0xffffff });
          frame.tint = 0x363c52;
          app.stage.addChild(frame);
          reelFramesRef.current.push(frame);
        }

        const snap = latestStateRef.current;
        applyReelPose(snap.symbols, snap.targets, snap.visualState, snap.progress, snap.reducedMotion);
        gpuStatsRef.current?.(1, snap.visualState === "PLAYING" && !snap.reducedMotion ? 1 : 0);
        renderFrame();

        document.addEventListener("visibilitychange", onVisibility);
        if (typeof ResizeObserver !== "undefined") {
          ro = new ResizeObserver(() => renderFrame());
          ro.observe(container);
        }
      } catch {
        if (!controller.isDisposed()) fallbackRef.current("asset_load_error");
      }
    }

    const rafId = requestAnimationFrame(() => {
      void mount();
    });

    return () => {
      disposedRef.current = true;
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      appRef.current = null;
      canvasRef.current = null;
      symbolTexRef.current = null;
      reelSpritesRef.current = [];
      reelFramesRef.current = [];
      gpuStatsRef.current?.(0, 0);
      controller.dispose();
    };
  }, [applyReelPose, renderFrame]);

  useEffect(() => {
    if (!subscribeProgress || visualState !== "PLAYING" || reducedMotion) return;
    return subscribeProgress((p) => {
      applyReelPose(symbols, targets, "PLAYING", p, false);
      renderFrame();
    });
  }, [applyReelPose, reducedMotion, renderFrame, subscribeProgress, symbols, targets, visualState]);

  useEffect(() => {
    gpuStatsRef.current?.(1, visualState === "PLAYING" && !reducedMotion ? 1 : 0);
    applyReelPose(symbols, targets, visualState, progress, reducedMotion);
    renderFrame();
  }, [applyReelPose, progress, reducedMotion, renderFrame, symbols, targets, visualState]);

  return (
    <div data-testid="slots-pixi-stage" className="flex flex-col items-center gap-4">
      <div ref={hostRef} className="flex min-h-[186px] w-full max-w-[380px] items-center justify-center">
        <div
          aria-hidden="true"
          className="h-[186px] w-full max-w-[360px] rounded-2xl border-2 border-[#e5b54d]/35 bg-[#11141c]"
        />
      </div>
      <div
        data-testid="slots-accessible-summary"
        className="flex min-h-[56px] w-full items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center"
      >
        {revealed ? (
          <p className="text-sm font-bold text-[var(--foreground)]">
            Combinação confirmada:{" "}
            <span className="text-[var(--accent-gold)]">{symbols.join(" | ")}</span> · Regra {ruleId} ·{" "}
            {won ? "Condição atendida" : "Sem combinação premiada"}
          </p>
        ) : (
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">
            Três rolos WebGL prontos · Parada sincronizada com EventBook.
          </p>
        )}
      </div>
    </div>
  );
}
