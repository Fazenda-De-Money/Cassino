"use client";

import { useEffect, useRef } from "react";
import { easeOutCubic } from "@/lib/motion/motion-tokens";
import {
  attachContextLossHandlers,
  createPixiTeardownController,
  detectWebGlSupport,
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

const POCKET_HEX = {
  RED: 0xb91c1c,
  BLACK: 0x181d29,
  GREEN: 0x0e7a45,
} as const;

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
  const highlightRef = useRef<{ visible: boolean; rotation: number } | null>(null);
  const fallbackRef = useRef(onFallbackRequired);
  const gpuStatsRef = useRef(onGpuStats);

  useEffect(() => {
    fallbackRef.current = onFallbackRequired;
    gpuStatsRef.current = onGpuStats;
  }, [onFallbackRequired, onGpuStats]);

  const deg = computeEmeraldRouletteWheelDeg(pocket, visualState, progress, reducedMotion);
  const revealed = visualState === "REVEALING" || visualState === "COMPLETED";
  const pocketColor = getRouletteColor(pocket);
  const parityLabel = pocket === 0 ? "ZERO" : pocket % 2 === 0 ? "PAR" : "ÍMPAR";

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;
    if (!detectWebGlSupport()) {
      fallbackRef.current("webgl_unavailable");
      return;
    }

    const controller = createPixiTeardownController();
    let ro: ResizeObserver | null = null;
    let io: IntersectionObserver | null = null;
    let labelTexture: { destroy: (destroySource?: boolean) => void } | null = null;
    let mountedStarted = false;

    async function mount() {
      if (mountedStarted || controller.isDisposed()) return;
      mountedStarted = true;
      try {
        const [PIXI] = await Promise.all([import("pixi.js"), import("pixi.js/unsafe-eval")]);
        if (controller.isDisposed() || !container) return;

        const cfg = resolvePixiRuntimeConfig({ maxFps: 60 });
        const app = new PIXI.Application();
        await app.init({
          width: 300,
          height: 300,
          backgroundAlpha: 0,
          antialias: cfg.antialias,
          resolution: cfg.resolution,
          autoDensity: true,
          preference: cfg.preference,
          powerPreference: cfg.powerPreference,
        });
        app.ticker.maxFPS = cfg.maxFps;

        const detach = attachContextLossHandlers(app.canvas, () => {
          fallbackRef.current("webgl_context_lost");
        });
        if (!controller.registerApp(app, detach)) return;

        app.canvas.setAttribute("data-testid", "roulette-pixi-canvas");
        app.canvas.setAttribute("aria-label", `Roleta Europeia WebGL · ${accessibleText}`);
        const gl = app.canvas.getContext("webgl2") ?? app.canvas.getContext("webgl");
        const dbg = gl?.getExtension("WEBGL_debug_renderer_info");
        if (gl) {
          app.canvas.dataset.webglRenderer = dbg
            ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
            : String(gl.getParameter(gl.RENDERER));
        }
        gpuStatsRef.current?.(2, 1);
        app.canvas.style.width = "100%";
        app.canvas.style.maxWidth = "300px";
        app.canvas.style.height = "auto";
        container.replaceChildren(app.canvas);

        const cx = 150;
        const cy = 150;
        const rim = new PIXI.Graphics();
        rim.circle(cx, cy, 146).fill(0x1f140d).stroke({ width: 3, color: 0xe5b54d });
        rim.circle(cx, cy, 141).fill(0x2c1d12).stroke({ width: 1.5, color: 0xa88743 });
        rim.circle(cx, cy, 134).fill(0x12151d).stroke({ width: 1.5, color: 0x363c52 });
        rim.circle(cx, cy, 129).stroke({ width: 1, color: 0x524833 });
        for (let d = 0; d < 8; d++) {
          const da = (d * Math.PI) / 4;
          const dx = cx + Math.cos(da) * 135;
          const dy = cy + Math.sin(da) * 135;
          const tx = -Math.sin(da) * 3.5;
          const ty = Math.cos(da) * 3.5;
          const nx = Math.cos(da) * 2.2;
          const ny = Math.sin(da) * 2.2;
          rim
            .poly([dx + nx, dy + ny, dx + tx, dy + ty, dx - nx, dy - ny, dx - tx, dy - ty])
            .fill(0xe5b54d)
            .stroke({ width: 0.8, color: 0x2c1d12 });
        }
        app.stage.addChild(rim);

        const wheel = new PIXI.Container();
        wheel.x = cx;
        wheel.y = cy;
        const stepRad = (Math.PI * 2) / EUROPEAN_ROULETTE_WHEEL_ORDER.length;

        // Batching único dos 37 setores + atlas único 2D para rótulos reduzem criação síncrona WebGL no mount().
        const wedges = new PIXI.Graphics();
        const scale = Math.min(2, cfg.resolution);
        const labelCanvas = document.createElement("canvas");
        labelCanvas.width = Math.round(264 * scale);
        labelCanvas.height = Math.round(264 * scale);
        const lctx = labelCanvas.getContext("2d");
        if (lctx) {
          lctx.scale(scale, scale);
          lctx.translate(132, 132);
          lctx.textAlign = "center";
          lctx.textBaseline = "middle";
          lctx.font = "700 9px sans-serif";
          lctx.fillStyle = "#f7f8fa";
        }

        EUROPEAN_ROULETTE_WHEEL_ORDER.forEach((num, idx) => {
          const a0 = -Math.PI / 2 + (idx - 0.5) * stepRad;
          const a1 = -Math.PI / 2 + (idx + 0.5) * stepRad;
          wedges
            .moveTo(Math.cos(a0) * 78, Math.sin(a0) * 78)
            .lineTo(Math.cos(a0) * 128, Math.sin(a0) * 128)
            .arc(0, 0, 128, a0, a1)
            .lineTo(Math.cos(a1) * 78, Math.sin(a1) * 78)
            .arc(0, 0, 78, a1, a0, true)
            .fill(POCKET_HEX[getRouletteColor(num)])
            .stroke({ width: 1, color: 0xa88743 });

          if (lctx) {
            const mid = -Math.PI / 2 + idx * stepRad;
            lctx.save();
            lctx.translate(Math.cos(mid) * 107, Math.sin(mid) * 107);
            lctx.rotate(mid + Math.PI / 2);
            lctx.fillText(String(num), 0, 0);
            lctx.restore();
          }
        });
        wheel.addChild(wedges);

        const tex = new PIXI.Texture({
          source: new PIXI.CanvasSource({ resource: labelCanvas, resolution: scale }),
        });
        labelTexture = tex;
        const labelsSprite = new PIXI.Sprite(tex);
        labelsSprite.anchor.set(0.5);
        labelsSprite.width = 264;
        labelsSprite.height = 264;
        wheel.addChild(labelsSprite);

        app.stage.addChild(wheel);
        wheelRef.current = wheel;

        const highlight = new PIXI.Graphics();
        highlight.x = cx;
        highlight.y = cy;
        highlight
          .moveTo(Math.cos(-Math.PI / 2 - stepRad / 2) * 78, Math.sin(-Math.PI / 2 - stepRad / 2) * 78)
          .lineTo(Math.cos(-Math.PI / 2 - stepRad / 2) * 128, Math.sin(-Math.PI / 2 - stepRad / 2) * 128)
          .arc(0, 0, 128, -Math.PI / 2 - stepRad / 2, -Math.PI / 2 + stepRad / 2)
          .lineTo(Math.cos(-Math.PI / 2 + stepRad / 2) * 78, Math.sin(-Math.PI / 2 + stepRad / 2) * 78)
          .stroke({ width: 3, color: 0xe5b54d });
        highlight.visible = false;
        app.stage.addChild(highlight);
        highlightRef.current = highlight;

        const hub = new PIXI.Graphics();
        hub.circle(cx, cy, 72).fill(0x162b22).stroke({ width: 2.5, color: 0xe5b54d });
        for (let s = 0; s < 4; s++) {
          const sa = (s * Math.PI) / 2 + Math.PI / 4;
          hub
            .moveTo(cx + Math.cos(sa) * 48, cy + Math.sin(sa) * 48)
            .lineTo(cx + Math.cos(sa) * 70, cy + Math.sin(sa) * 70)
            .stroke({ width: 2.2, color: 0xd9a441 });
        }
        hub.circle(cx, cy, 50).fill(0x141720).stroke({ width: 2, color: 0x16b364 });
        hub.circle(cx, cy, 44).stroke({ width: 1, color: 0x363c52 });
        app.stage.addChild(hub);

        const ball = new PIXI.Container();
        const ballShadow = new PIXI.Graphics();
        ballShadow.circle(1.4, 1.8, 5.8).fill({ color: 0x05070a, alpha: 0.55 });
        const ballBody = new PIXI.Graphics();
        ballBody.circle(0, 0, 5.4).fill(0xf7f8fa).stroke({ width: 1.4, color: 0x181a22 });
        ballBody.circle(-1.6, -1.6, 1.7).fill(0xffffff);
        ball.addChild(ballShadow, ballBody);
        ball.x = cx;
        ball.y = cy - 90;
        ball.visible = false;
        app.stage.addChild(ball);
        ballRef.current = ball;

        const pointer = new PIXI.Graphics();
        pointer.poly([cx, 18, cx - 8, 4, cx + 8, 4]).fill(0xe5b54d).stroke({ width: 1.5, color: 0x181a22 });
        app.stage.addChild(pointer);

        if (typeof ResizeObserver !== "undefined") {
          ro = new ResizeObserver(() => {
            if (!controller.isDisposed()) {
              app.renderer.render(app.stage);
            }
          });
          ro.observe(container);
        }
      } catch {
        if (!controller.isDisposed()) {
          fallbackRef.current("webgl_unavailable");
        }
      }
    }

    const inViewportNow =
      typeof IntersectionObserver === "undefined" ||
      container.getBoundingClientRect().top < window.innerHeight + 160;

    if (inViewportNow) {
      void mount();
    } else {
      io = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            io?.disconnect();
            io = null;
            void mount();
          }
        },
        { rootMargin: "160px 0px" },
      );
      io.observe(container);
    }

    return () => {
      io?.disconnect();
      ro?.disconnect();
      wheelRef.current = null;
      ballRef.current = null;
      highlightRef.current = null;
      gpuStatsRef.current?.(0, 0);
      labelTexture?.destroy(true);
      labelTexture = null;
      controller.dispose();
    };
  }, [accessibleText]);

  useEffect(() => {
    if (!subscribeProgress || visualState !== "PLAYING" || reducedMotion) return;
    return subscribeProgress((p) => {
      const nextDeg = computeEmeraldRouletteWheelDeg(pocket, "PLAYING", p, false);
      if (wheelRef.current) wheelRef.current.rotation = (nextDeg * Math.PI) / 180;
      if (ballRef.current) {
        ballRef.current.visible = true;
        const radius = 124 - easeOutCubic(p) * 32;
        const rad = ((-90 - (1 - easeOutCubic(p)) * 540) * Math.PI) / 180;
        ballRef.current.x = 150 + Math.cos(rad) * radius;
        ballRef.current.y = 150 + Math.sin(rad) * radius;
      }
    });
  }, [pocket, reducedMotion, subscribeProgress, visualState]);

  useEffect(() => {
    if (wheelRef.current) {
      wheelRef.current.rotation = (deg * Math.PI) / 180;
    }
    if (highlightRef.current) {
      highlightRef.current.visible = revealed;
    }
    if (ballRef.current) {
      const showBall = visualState === "PLAYING" || revealed;
      ballRef.current.visible = showBall;
      if (showBall) {
        const radius = visualState === "PLAYING" && !reducedMotion ? 124 - easeOutCubic(progress) * 32 : 90;
        const rad =
          visualState === "PLAYING" && !reducedMotion
            ? ((-90 - (1 - easeOutCubic(progress)) * 540) * Math.PI) / 180
            : -Math.PI / 2;
        ballRef.current.x = 150 + Math.cos(rad) * radius;
        ballRef.current.y = 150 + Math.sin(rad) * radius;
      }
    }
  }, [deg, progress, reducedMotion, revealed, visualState]);

  return (
    <div data-testid="roulette-pixi-stage" className="flex flex-col items-center gap-4">
      <div className="relative flex w-full max-w-[300px] items-center justify-center">
        <div ref={hostRef} className="flex min-h-[260px] w-full items-center justify-center" />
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
        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center"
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
