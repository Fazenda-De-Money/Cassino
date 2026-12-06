"use client";

import { useCallback, useEffect, useRef } from "react";
import type { Container as PixiContainer, Graphics as PixiGraphics, Text as PixiText } from "pixi.js";
import type { SlotSymbol } from "@/lib/presentation/event-book-types";
import {
  attachContextLossHandlers,
  createPixiTeardownController,
  hasWebGlRuntimeApi,
  resolvePixiRuntimeConfig,
} from "@/lib/renderer/pixi-lifecycle";
import type { FallbackReason } from "@/lib/presentation/use-presentation-controller";
import {
  resolveReelSymbolAtProgress,
  SLOT_SYMBOL_META,
  SLOT_SYMBOL_RING,
  type EmeraldSlotsVisualProps,
} from "./EmeraldSlotsSvg";

export interface EmeraldSlotsPixiProps extends EmeraldSlotsVisualProps {
  onFallbackRequired: (reason: Exclude<FallbackReason, null>) => void;
  onGpuStats?: (textures: number, tickers: number) => void;
}

function drawSymbolEmblem(PIXI: typeof import("pixi.js"), sym: SlotSymbol): PixiContainer {
  const wrap = new PIXI.Container();
  const g = new PIXI.Graphics();
  const accent = SLOT_SYMBOL_META[sym].hex;
  g.roundRect(-22, -22, 44, 44, 10).fill(0x131620).stroke({ width: 1.8, color: accent });

  if (sym === "DIAMOND") {
    g.poly([0, -14, 14, 0, 0, 14, -14, 0]).fill(0x16b364).stroke({ width: 1.6, color: 0xe5b54d });
    g.poly([0, -7, 7, 0, 0, 7, -7, 0]).fill(0x34d399);
  } else if (sym === "CHERRY") {
    g.moveTo(-6, 2).quadraticCurveTo(0, -13, 6, 2).stroke({ width: 2, color: 0x16b364 });
    g.circle(-7, 6, 6.2).fill(0xe11d48).stroke({ width: 1.1, color: 0xf7f8fa });
    g.circle(7, 6, 6.2).fill(0xbe123c).stroke({ width: 1.1, color: 0xf7f8fa });
    g.circle(-9, 4, 1.8).fill(0xffccd5);
  } else if (sym === "LEMON") {
    g.ellipse(0, 1, 13, 8.8).fill(0xeab308).stroke({ width: 1.4, color: 0xfef08a });
    g.ellipse(-3, -2, 5, 2.2).fill({ color: 0xfef9c3, alpha: 0.65 });
    g.ellipse(9, -8, 4.2, 2).fill(0x16b364);
  } else if (sym === "BELL") {
    g.moveTo(-10, 7).bezierCurveTo(-9, -9, -4, -12, 0, -12).bezierCurveTo(4, -12, 9, -9, 10, 7).closePath().fill(0xe5b54d).stroke({ width: 1.2, color: 0xf7f8fa });
    g.circle(0, 11, 3.2).fill(0xd9a441);
  } else {
    const txt = new PIXI.Text({
      text: sym === "SEVEN" ? "777" : "BAR",
      style: { fontSize: sym === "SEVEN" ? 15 : 12, fontWeight: "800", fill: accent, fontFamily: "sans-serif" },
    });
    txt.anchor.set(0.5);
    wrap.addChild(g, txt);
    return wrap;
  }

  wrap.addChild(g);
  return wrap;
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
  const reelEmblemsRef = useRef<Array<{ container: PixiContainer; map: Record<SlotSymbol, PixiContainer> }>>([]);
  const fallbackRef = useRef(onFallbackRequired);
  const gpuStatsRef = useRef(onGpuStats);
  const accessibleTextRef = useRef(accessibleText);
  const initialSymbolsRef = useRef(symbols);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const appRef = useRef<{ renderer: { render: (stage: unknown) => void }; stage: unknown } | null>(null);
  const disposedRef = useRef(false);

  const renderFrame = useCallback(() => {
    const app = appRef.current;
    if (!app || disposedRef.current) return;
    if (typeof document !== "undefined" && document.hidden) return;
    app.renderer.render(app.stage);
  }, []);

  useEffect(() => {
    fallbackRef.current = onFallbackRequired;
    gpuStatsRef.current = onGpuStats;
  }, [onFallbackRequired, onGpuStats]);

  useEffect(() => {
    accessibleTextRef.current = accessibleText;
    if (canvasRef.current) {
      canvasRef.current.setAttribute("aria-label", `Cilindros 3x1 WebGL · ${accessibleText}`);
    }
  }, [accessibleText]);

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
      try {
        const [PIXI] = await Promise.all([import("pixi.js"), import("pixi.js/unsafe-eval")]);
        if (controller.isDisposed() || !container) return;

        const cfg = resolvePixiRuntimeConfig({ maxFps: 60 });
        const app = new PIXI.Application();
        await app.init({
          width: 360,
          height: 170,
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

        appRef.current = app as unknown as { renderer: { render: (stage: unknown) => void }; stage: unknown };
        canvasRef.current = app.canvas;
        app.canvas.setAttribute("data-testid", "slots-pixi-canvas");
        app.canvas.setAttribute("aria-label", `Cilindros 3x1 WebGL · ${accessibleTextRef.current}`);
        app.canvas.dataset.webglActive = "true";
        gpuStatsRef.current?.(3, 0);
        app.canvas.style.width = "100%";
        app.canvas.style.maxWidth = "360px";
        app.canvas.style.height = "auto";
        container.replaceChildren(app.canvas);

        const housing = new PIXI.Graphics();
        housing.roundRect(4, 4, 352, 162, 16).fill(0x11141c).stroke({ width: 2.2, color: 0xe5b54d });
        housing.roundRect(10, 10, 340, 150, 12).stroke({ width: 1, color: 0x363c52 });
        app.stage.addChild(housing);

        const payline = new PIXI.Graphics();
        payline.rect(14, 84, 332, 2).fill({ color: 0xe5b54d, alpha: 0.45 });
        payline.poly([8, 79, 15, 85, 8, 91]).fill(0xe5b54d);
        payline.poly([352, 79, 345, 85, 352, 91]).fill(0xe5b54d);
        app.stage.addChild(payline);

        reelLabelsRef.current = [];
        reelFramesRef.current = [];
        reelEmblemsRef.current = [];

        for (let i = 0; i < 3; i++) {
          const x = 18 + i * 112;
          const cardBg = new PIXI.Graphics();
          cardBg.roundRect(x, 18, 100, 134, 12).fill(0x181a22).stroke({ width: 1.5, color: 0x363c52 });
          cardBg.roundRect(x + 2, 20, 96, 20, 9).fill({ color: 0x090b10, alpha: 0.55 });
          cardBg.roundRect(x + 2, 130, 96, 20, 9).fill({ color: 0x090b10, alpha: 0.55 });
          app.stage.addChild(cardBg);

          const card = new PIXI.Graphics();
          card.roundRect(x, 18, 100, 134, 12).stroke({ width: 2.5, color: 0xffffff });
          card.tint = 0x363c52;
          app.stage.addChild(card);
          reelFramesRef.current.push(card);

          const header = new PIXI.Text({
            text: `ROLO ${i + 1}`,
            style: { fontSize: 9.5, fontWeight: "700", fill: 0xb4bcd0, fontFamily: "sans-serif" },
          });
          header.anchor.set(0.5);
          header.x = x + 50;
          header.y = 32;
          app.stage.addChild(header);

          const emblemHost = new PIXI.Container();
          emblemHost.x = x + 50;
          emblemHost.y = 77;
          const map = {} as Record<SlotSymbol, PixiContainer>;
          for (const sym of SLOT_SYMBOL_RING) {
            const gSym = drawSymbolEmblem(PIXI, sym);
            gSym.visible = sym === initialSymbolsRef.current[i];
            emblemHost.addChild(gSym);
            map[sym] = gSym;
          }
          app.stage.addChild(emblemHost);
          reelEmblemsRef.current.push({ container: emblemHost, map });

          const symTxt = new PIXI.Text({
            text: initialSymbolsRef.current[i]!,
            style: { fontSize: 11.5, fontWeight: "800", fill: 0xf7f8fa, fontFamily: "sans-serif" },
          });
          symTxt.anchor.set(0.5);
          symTxt.x = x + 50;
          symTxt.y = 128;
          app.stage.addChild(symTxt);
          reelLabelsRef.current.push(symTxt);
        }

        renderFrame();
        document.addEventListener("visibilitychange", onVisibility);

        if (typeof ResizeObserver !== "undefined") {
          ro = new ResizeObserver(() => {
            renderFrame();
          });
          ro.observe(container);
        }
      } catch {
        if (!controller.isDisposed()) fallbackRef.current("webgl_unavailable");
      }
    }

    void mount();
    return () => {
      disposedRef.current = true;
      ro?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      appRef.current = null;
      canvasRef.current = null;
      reelLabelsRef.current = [];
      reelFramesRef.current = [];
      reelEmblemsRef.current = [];
      gpuStatsRef.current?.(0, 0);
      controller.dispose();
    };
  }, [renderFrame]);

  useEffect(() => {
    if (!subscribeProgress || visualState !== "PLAYING" || reducedMotion) return;
    return subscribeProgress((p) => {
      for (let i = 0; i < 3; i++) {
        const { symbol, settled } = resolveReelSymbolAtProgress(i, symbols[i]!, "PLAYING", p, false);
        const label = reelLabelsRef.current[i];
        const frame = reelFramesRef.current[i];
        const emblem = reelEmblemsRef.current[i];
        const meta = SLOT_SYMBOL_META[symbol];
        if (emblem) {
          emblem.container.y = 77 + (settled ? 0 : Math.sin(p * Math.PI * 16 + i) * 4);
          for (const sym of SLOT_SYMBOL_RING) emblem.map[sym].visible = sym === symbol;
        }
        if (label) {
          label.text = symbol;
          label.style.fill = meta.hex;
        }
        if (frame) frame.tint = settled ? 0x16b364 : 0x363c52;
      }
      renderFrame();
    });
  }, [reducedMotion, renderFrame, subscribeProgress, symbols, visualState]);

  useEffect(() => {
    gpuStatsRef.current?.(3, visualState === "PLAYING" && !reducedMotion ? 1 : 0);
    for (let i = 0; i < 3; i++) {
      const { symbol, settled } = resolveReelSymbolAtProgress(i, symbols[i]!, visualState, progress, reducedMotion);
      const label = reelLabelsRef.current[i];
      const frame = reelFramesRef.current[i];
      const emblem = reelEmblemsRef.current[i];
      const meta = SLOT_SYMBOL_META[symbol];
      if (emblem) {
        emblem.container.y = 77;
        for (const sym of SLOT_SYMBOL_RING) emblem.map[sym].visible = sym === symbol;
      }
      if (label) {
        label.text = symbol;
        label.style.fill = meta.hex;
      }
      if (frame) {
        const highlighted = revealed && targets.includes(`reel:${i}`);
        frame.tint = highlighted ? 0xe5b54d : settled ? 0x16b364 : 0x363c52;
      }
    }
    renderFrame();
  }, [progress, reducedMotion, renderFrame, revealed, symbols, targets, visualState]);

  return (
    <div data-testid="slots-pixi-stage" className="flex flex-col items-center gap-4">
      <div ref={hostRef} className="flex min-h-[170px] w-full max-w-[380px] items-center justify-center" />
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
