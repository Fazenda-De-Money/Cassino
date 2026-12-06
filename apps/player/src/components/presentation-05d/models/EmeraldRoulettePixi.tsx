"use client";

import { useCallback, useEffect, useRef } from "react";
import { easeOutCubic } from "@/lib/motion/motion-tokens";
import {
  attachContextLossHandlers,
  createPixiTeardownController,
  hasWebGlRuntimeApi,
  loadLocalPixiTexture,
  resolvePixiRuntimeConfig,
} from "@/lib/renderer/pixi-lifecycle";
import { EUROPEAN_ROULETTE_WHEEL_ORDER, getRouletteColor } from "@/lib/renderer/types";
import type { FallbackReason } from "@/lib/presentation/use-presentation-controller";
import { computeEmeraldRouletteWheelDeg, type EmeraldRouletteVisualProps } from "./EmeraldRouletteSvg";

export interface EmeraldRoulettePixiProps extends EmeraldRouletteVisualProps {
  onFallbackRequired: (reason: Exclude<FallbackReason, null>) => void;
  onGpuStats?: (textures: number, tickers: number) => void;
}

const COLOR_PT_LABEL = {
  RED: "VERMELHO",
  BLACK: "PRETO",
  GREEN: "VERDE",
} as const;

const ROULETTE_ASSETS = [
  "/art/emerald/stage/roulette-rim-25d.webp",
  "/art/emerald/stage/roulette-wheel-25d.webp",
  "/art/emerald/stage/roulette-ball-25d.webp",
] as const;

function computeBallCoords(visualState: string, progress: number, reducedMotion: boolean) {
  if (visualState !== "PLAYING" || reducedMotion) {
    return { x: 150, y: 150 - 92 };
  }
  const clamped = Math.min(1, Math.max(0, progress));
  const eased = easeOutCubic(clamped);
  const settleMicro = clamped > 0.88 ? Math.sin(((clamped - 0.88) / 0.12) * Math.PI * 2) * (1 - clamped) * 14 : 0;
  const radius = 131 - eased * 39 + settleMicro;
  const rad = ((-90 - (1 - eased) * 540) * Math.PI) / 180;
  return { x: 150 + Math.cos(rad) * radius, y: 150 + Math.sin(rad) * radius };
}

export function EmeraldRoulettePixi({
  pocket,
  mode,
  won,
  visualState,
  progress,
  subscribeProgress,
  reducedMotion,
  accessibleText,
  onFallbackRequired,
  onGpuStats,
}: EmeraldRoulettePixiProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const wheelRef = useRef<{ rotation: number } | null>(null);
  const ballRef = useRef<{ x: number; y: number; visible: boolean } | null>(null);
  const highlightRef = useRef<{ visible: boolean } | null>(null);
  const fallbackRef = useRef(onFallbackRequired);
  const gpuStatsRef = useRef(onGpuStats);
  const accessibleTextRef = useRef(accessibleText);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const appRef = useRef<{ renderer: { render: (stage: unknown) => void }; stage: unknown } | null>(null);
  const disposedRef = useRef(false);
  const latestStateRef = useRef({ pocket, visualState, progress, reducedMotion });

  useEffect(() => {
    fallbackRef.current = onFallbackRequired;
    gpuStatsRef.current = onGpuStats;
    latestStateRef.current = { pocket, visualState, progress, reducedMotion };
  }, [onFallbackRequired, onGpuStats, pocket, progress, reducedMotion, visualState]);

  useEffect(() => {
    accessibleTextRef.current = accessibleText;
    if (canvasRef.current) {
      canvasRef.current.setAttribute("aria-label", `Roleta Europeia WebGL · ${accessibleText}`);
    }
  }, [accessibleText]);

  const renderFrame = useCallback(() => {
    const app = appRef.current;
    if (!app || disposedRef.current) return;
    if (typeof document !== "undefined" && document.hidden) return;
    app.renderer.render(app.stage);
  }, []);

  const deg = computeEmeraldRouletteWheelDeg(pocket, visualState, progress, reducedMotion);
  const revealed = visualState === "REVEALING" || visualState === "COMPLETED";
  const pocketColor = getRouletteColor(pocket);
  const parityLabel = pocket === 0 ? "ZERO" : pocket % 2 === 0 ? "PAR" : "ÍMPAR";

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
          width: 300,
          height: 300,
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
        const [rimTex, wheelTex, ballTex] = await Promise.all(
          ROULETTE_ASSETS.map((url) => loadLocalPixiTexture(PIXI, url)),
        );
        if (controller.isDisposed() || !container) return;

        appRef.current = app as unknown as { renderer: { render: (stage: unknown) => void }; stage: unknown };
        canvasRef.current = app.canvas;
        app.canvas.setAttribute("data-testid", "roulette-pixi-canvas");
        app.canvas.setAttribute("aria-label", `Roleta Europeia WebGL · ${accessibleTextRef.current}`);
        app.canvas.dataset.webglActive = "true";
        app.canvas.style.width = "100%";
        app.canvas.style.maxWidth = "300px";
        app.canvas.style.height = "auto";
        container.replaceChildren(app.canvas);

        const rimSprite = new PIXI.Sprite(rimTex);
        rimSprite.width = 300;
        rimSprite.height = 300;

        const wheelSprite = new PIXI.Sprite(wheelTex);
        wheelSprite.width = 300;
        wheelSprite.height = 300;
        wheelSprite.anchor.set(0.5);
        wheelSprite.x = 150;
        wheelSprite.y = 150;
        wheelRef.current = wheelSprite;

        const stepRad = (Math.PI * 2) / EUROPEAN_ROULETTE_WHEEL_ORDER.length;
        const highlight = new PIXI.Graphics();
        highlight.x = 150;
        highlight.y = 150;
        highlight
          .moveTo(Math.cos(-Math.PI / 2 - stepRad / 2) * 78, Math.sin(-Math.PI / 2 - stepRad / 2) * 78)
          .lineTo(Math.cos(-Math.PI / 2 - stepRad / 2) * 127, Math.sin(-Math.PI / 2 - stepRad / 2) * 127)
          .arc(0, 0, 127, -Math.PI / 2 - stepRad / 2, -Math.PI / 2 + stepRad / 2)
          .lineTo(Math.cos(-Math.PI / 2 + stepRad / 2) * 78, Math.sin(-Math.PI / 2 + stepRad / 2) * 78)
          .stroke({ width: 3, color: 0xe5b54d });
        highlight.visible = false;
        highlightRef.current = highlight;

        const ballSprite = new PIXI.Sprite(ballTex);
        ballSprite.width = 16;
        ballSprite.height = 16;
        ballSprite.anchor.set(0.5);
        ballSprite.x = 150;
        ballSprite.y = 58;
        ballSprite.visible = false;
        ballRef.current = ballSprite;

        app.stage.addChild(rimSprite, wheelSprite, highlight, ballSprite);

        const snap = latestStateRef.current;
        const snapRev = snap.visualState === "REVEALING" || snap.visualState === "COMPLETED";
        wheelSprite.rotation = (computeEmeraldRouletteWheelDeg(snap.pocket, snap.visualState, snap.progress, snap.reducedMotion) * Math.PI) / 180;
        highlight.visible = snapRev;
        const showBall = snap.visualState === "PLAYING" || snapRev;
        ballSprite.visible = showBall;
        if (showBall) {
          const bc = computeBallCoords(snap.visualState, snap.progress, snap.reducedMotion);
          ballSprite.x = bc.x;
          ballSprite.y = bc.y;
        }
        gpuStatsRef.current?.(ROULETTE_ASSETS.length, snap.visualState === "PLAYING" && !snap.reducedMotion ? 1 : 0);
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
      wheelRef.current = null;
      ballRef.current = null;
      highlightRef.current = null;
      gpuStatsRef.current?.(0, 0);
      controller.dispose();
    };
  }, [renderFrame]);

  useEffect(() => {
    if (!subscribeProgress || visualState !== "PLAYING" || reducedMotion) return;
    return subscribeProgress((p) => {
      const nextDeg = computeEmeraldRouletteWheelDeg(pocket, "PLAYING", p, false);
      if (wheelRef.current) wheelRef.current.rotation = (nextDeg * Math.PI) / 180;
      if (ballRef.current) {
        ballRef.current.visible = true;
        const bc = computeBallCoords("PLAYING", p, false);
        ballRef.current.x = bc.x;
        ballRef.current.y = bc.y;
      }
      renderFrame();
    });
  }, [pocket, reducedMotion, renderFrame, subscribeProgress, visualState]);

  useEffect(() => {
    gpuStatsRef.current?.(ROULETTE_ASSETS.length, visualState === "PLAYING" && !reducedMotion ? 1 : 0);
    if (wheelRef.current) wheelRef.current.rotation = (deg * Math.PI) / 180;
    if (highlightRef.current) highlightRef.current.visible = revealed;
    if (ballRef.current) {
      const showBall = visualState === "PLAYING" || revealed;
      ballRef.current.visible = showBall;
      if (showBall) {
        const bc = computeBallCoords(visualState, progress, reducedMotion);
        ballRef.current.x = bc.x;
        ballRef.current.y = bc.y;
      }
    }
    renderFrame();
  }, [deg, progress, reducedMotion, renderFrame, revealed, visualState]);

  return (
    <div data-testid="roulette-pixi-stage" className="flex flex-col items-center gap-4">
      <div className="relative flex w-full max-w-[300px] items-center justify-center">
        <div ref={hostRef} className="flex min-h-[260px] w-full items-center justify-center">
          <div
            aria-hidden="true"
            className="h-[260px] w-[260px] rounded-full border-2 border-[#e5b54d]/35 bg-[#12151d]"
          />
        </div>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xl font-extrabold text-[#f7f8fa]">
            {revealed ? String(pocket) : visualState === "PLAYING" ? "•••" : "0–36"}
          </span>
          <span className="text-[10px] font-bold tracking-[0.06em] text-[#e5b54d]">
            {revealed ? COLOR_PT_LABEL[pocketColor] : `MODO ${mode}`}
          </span>
        </div>
      </div>

      <div
        data-testid="roulette-accessible-summary"
        className="flex min-h-[56px] w-full items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center"
      >
        {revealed ? (
          <p className="text-sm font-bold text-[var(--foreground)]">
            Casa confirmada: <span className="text-[var(--accent-gold)]">{pocket}</span> ·{" "}
            {pocketColor === "GREEN" ? "VERDE (Zero)" : pocketColor === "RED" ? "VERMELHO" : "PRETO"} · Paridade{" "}
            {parityLabel} · {won ? "Condição atendida" : "Condição não atendida"}
          </p>
        ) : (
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">
            Roda europeia WebGL de 37 casas pronta · Condição: {mode}.
          </p>
        )}
      </div>
    </div>
  );
}
