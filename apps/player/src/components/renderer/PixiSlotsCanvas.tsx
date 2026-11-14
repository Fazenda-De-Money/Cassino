"use client";

import { useEffect, useRef } from "react";
import {
  attachContextLossHandlers,
  createPixiTeardownController,
  resolvePixiRuntimeConfig,
} from "@/lib/renderer/pixi-lifecycle";
import type { PresentationPhase } from "@/lib/renderer/types";

interface PixiSlotsCanvasProps {
  symbols: [string, string, string];
  phase: PresentationPhase;
  maxFps: 30 | 60;
  reducedMotion: boolean;
  onFallbackToSvg: (reason: string) => void;
}

const SYMBOL_ACCENT: Record<string, number> = {
  SEVEN: 0xf59e0b,
  DIAMOND: 0x38bdf8,
  BELL: 0xeab308,
  BAR: 0x14b8a6,
  LEMON: 0xfacc15,
  CHERRY: 0xf43f5e,
};

export function PixiSlotsCanvas({
  symbols,
  phase,
  maxFps,
  reducedMotion,
  onFallbackToSvg,
}: PixiSlotsCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const symbolKey = symbols.join("|");

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const controller = createPixiTeardownController();
    let rafSlots = 0;

    async function mountPixi() {
      try {
        const PIXI = await import("pixi.js");
        if (controller.isDisposed() || !container) return;

        const cfg = resolvePixiRuntimeConfig({ maxFps });
        const app = new PIXI.Application();
        await app.init({
          width: 312,
          height: 120,
          backgroundAlpha: 0,
          antialias: cfg.antialias,
          resolution: cfg.resolution,
          autoDensity: true,
          preference: cfg.preference,
          powerPreference: cfg.powerPreference,
        });

        app.ticker.maxFPS = cfg.maxFps;

        const detachListeners = attachContextLossHandlers(
          app.canvas,
          () => onFallbackToSvg("Contexto WebGL perdido (webglcontextlost) — alternado para SVG acessível."),
          () => {},
        );

        if (!controller.registerApp(app, detachListeners)) return;

        app.canvas.setAttribute("data-testid", "pixi-slots-canvas");
        app.canvas.setAttribute("aria-label", `Slots WebGL combinação ${symbolKey}`);
        container.replaceChildren(app.canvas);

        const reels: InstanceType<typeof PIXI.Container>[] = [];
        symbols.forEach((sym, idx) => {
          const reel = new PIXI.Container();
          reel.x = 12 + idx * 100;
          reel.y = 14;

          const frame = new PIXI.Graphics();
          const accent = SYMBOL_ACCENT[sym] ?? 0x38bdf8;
          frame.roundRect(0, 0, 88, 92, 10).fill(0x0f172a);
          frame.roundRect(0, 0, 88, 92, 10).stroke({ width: 2, color: accent, alpha: 0.9 });

          const label = new PIXI.Text({
            text: sym.slice(0, 7),
            style: { fill: 0xf8fafc, fontSize: 14, fontWeight: "700", fontFamily: "monospace" },
          });
          label.anchor.set(0.5);
          label.x = 44;
          label.y = 46;

          reel.addChild(frame, label);
          reels.push(reel);
          app.stage.addChild(reel);
        });

        if (!reducedMotion && phase === "TRANSITIONING") {
          let progress = 0;
          const animate = () => {
            if (controller.isDisposed()) return;
            progress = Math.min(1, progress + 0.08);
            const eased = 1 - Math.pow(1 - progress, 3);
            reels.forEach((reel) => {
              reel.y = 14 - (1 - eased) * 12;
            });
            if (progress < 1) {
              rafSlots = requestAnimationFrame(animate);
            }
          };
          rafSlots = requestAnimationFrame(animate);
        }
      } catch {
        if (!controller.isDisposed()) {
          onFallbackToSvg("Inicialização WebGL indisponível neste dispositivo — exibindo SVG acessível.");
        }
      }
    }

    void mountPixi();

    return () => {
      if (rafSlots) cancelAnimationFrame(rafSlots);
      controller.dispose();
    };
  }, [maxFps, onFallbackToSvg, phase, reducedMotion, symbolKey, symbols]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        ref={hostRef}
        className="flex h-[120px] w-[312px] items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)]"
      />
      <p className="font-mono text-xs text-[var(--muted-foreground)]">
        Combinação exata (PixiJS v8): {symbols.join(" | ")}
      </p>
    </div>
  );
}
