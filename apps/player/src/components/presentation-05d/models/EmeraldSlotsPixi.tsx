"use client";

import { useEffect, useRef } from "react";
import type { Graphics as PixiGraphics, Text as PixiText } from "pixi.js";
import {
  attachContextLossHandlers,
  createPixiTeardownController,
  detectWebGlSupport,
  resolvePixiRuntimeConfig,
} from "@/lib/renderer/pixi-lifecycle";
import type { FallbackReason } from "@/lib/presentation/use-presentation-controller";
import {
  resolveReelSymbolAtProgress,
  SLOT_SYMBOL_META,
  type EmeraldSlotsVisualProps,
} from "./EmeraldSlotsSvg";

export interface EmeraldSlotsPixiProps extends EmeraldSlotsVisualProps {
  onFallbackRequired: (reason: Exclude<FallbackReason, null>) => void;
  onGpuStats?: (textures: number, tickers: number) => void;
}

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
  const reelLabelsRef = useRef<PixiText[]>([]);
  const reelFramesRef = useRef<PixiGraphics[]>([]);
  const fallbackRef = useRef(onFallbackRequired);
  const gpuStatsRef = useRef(onGpuStats);

  useEffect(() => {
    fallbackRef.current = onFallbackRequired;
    gpuStatsRef.current = onGpuStats;
  }, [onFallbackRequired, onGpuStats]);
  const revealed = visualState === "REVEALING" || visualState === "COMPLETED";

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;
    if (!detectWebGlSupport()) {
      fallbackRef.current("webgl_unavailable");
      return;
    }

    const controller = createPixiTeardownController();
    let ro: ResizeObserver | null = null;

    async function mount() {
      try {
        const [PIXI] = await Promise.all([import("pixi.js"), import("pixi.js/unsafe-eval")]);
        if (controller.isDisposed() || !container) return;

        const cfg = resolvePixiRuntimeConfig({ maxFps: 60 });
        const app = new PIXI.Application();
        await app.init({
          width: 360,
          height: 170,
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

        app.canvas.setAttribute("data-testid", "slots-pixi-canvas");
        app.canvas.setAttribute("aria-label", `Cilindros 3x1 WebGL · ${accessibleText}`);
        const gl = app.canvas.getContext("webgl2") ?? app.canvas.getContext("webgl");
        const dbg = gl?.getExtension("WEBGL_debug_renderer_info");
        if (gl) {
          app.canvas.dataset.webglRenderer = dbg
            ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
            : String(gl.getParameter(gl.RENDERER));
        }
        gpuStatsRef.current?.(3, 1);
        app.canvas.style.width = "100%";
        app.canvas.style.maxWidth = "360px";
        app.canvas.style.height = "auto";
        container.replaceChildren(app.canvas);

        const housing = new PIXI.Graphics();
        housing.roundRect(4, 4, 352, 162, 16).fill(0x141720).stroke({ width: 2, color: 0xe5b54d });
        app.stage.addChild(housing);

        const payline = new PIXI.Graphics();
        payline.rect(14, 84, 332, 2).fill({ color: 0xe5b54d, alpha: 0.45 });
        app.stage.addChild(payline);

        reelLabelsRef.current = [];
        reelFramesRef.current = [];

        for (let i = 0; i < 3; i++) {
          const x = 18 + i * 112;
          const cardBg = new PIXI.Graphics();
          cardBg.roundRect(x, 18, 100, 134, 12).fill(0x181a22).stroke({ width: 1.5, color: 0x363c52 });
          app.stage.addChild(cardBg);

          const card = new PIXI.Graphics();
          card.roundRect(x, 18, 100, 134, 12).stroke({ width: 2.5, color: 0xffffff });
          card.tint = 0x363c52;
          app.stage.addChild(card);
          reelFramesRef.current.push(card);

          const header = new PIXI.Text({
            text: `ROLO ${i + 1}`,
            style: { fontSize: 10, fontWeight: "700", fill: 0xb4bcd0, fontFamily: "sans-serif" },
          });
          header.anchor.set(0.5);
          header.x = x + 50;
          header.y = 34;
          app.stage.addChild(header);

          const symTxt = new PIXI.Text({
            text: symbols[i]!,
            style: { fontSize: 14, fontWeight: "800", fill: 0xf7f8fa, fontFamily: "sans-serif" },
          });
          symTxt.anchor.set(0.5);
          symTxt.x = x + 50;
          symTxt.y = 85;
          app.stage.addChild(symTxt);
          reelLabelsRef.current.push(symTxt);
        }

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

    void mount();
    return () => {
      ro?.disconnect();
      reelLabelsRef.current = [];
      reelFramesRef.current = [];
      gpuStatsRef.current?.(0, 0);
      controller.dispose();
    };
  }, [accessibleText, symbols]);

  useEffect(() => {
    if (!subscribeProgress || visualState !== "PLAYING" || reducedMotion) return;
    return subscribeProgress((p) => {
      for (let i = 0; i < 3; i++) {
        const { symbol, settled } = resolveReelSymbolAtProgress(i, symbols[i]!, "PLAYING", p, false);
        const label = reelLabelsRef.current[i];
        const frame = reelFramesRef.current[i];
        const meta = SLOT_SYMBOL_META[symbol];
        if (label) {
          label.text = `${meta.short}\n${symbol}`;
          label.style.fill = meta.hex;
        }
        if (frame) {
          frame.tint = settled ? 0x16b364 : 0x363c52;
        }
      }
    });
  }, [reducedMotion, subscribeProgress, symbols, visualState]);

  useEffect(() => {
    for (let i = 0; i < 3; i++) {
      const { symbol, settled } = resolveReelSymbolAtProgress(
        i,
        symbols[i]!,
        visualState,
        progress,
        reducedMotion,
      );
      const label = reelLabelsRef.current[i];
      const frame = reelFramesRef.current[i];
      const meta = SLOT_SYMBOL_META[symbol];
      if (label) {
        label.text = `${meta.short}\n${symbol}`;
        label.style.fill = meta.hex;
      }
      if (frame) {
        const highlighted = revealed && targets.includes(`reel:${i}`);
        frame.tint = highlighted ? 0xe5b54d : settled ? 0x16b364 : 0x363c52;
      }
    }
  }, [progress, reducedMotion, revealed, symbols, targets, visualState]);

  return (
    <div data-testid="slots-pixi-stage" className="flex flex-col items-center gap-4">
      <div
        ref={hostRef}
        className="flex min-h-[170px] w-full max-w-[380px] items-center justify-center"
      />
      <div
        data-testid="slots-accessible-summary"
        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center"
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
