"use client";

import { useEffect, useRef } from "react";
import {
  attachContextLossHandlers,
  createPixiTeardownController,
  resolvePixiRuntimeConfig,
} from "@/lib/renderer/pixi-lifecycle";
import {
  computeRouletteTargetAngle,
  EUROPEAN_ROULETTE_WHEEL_ORDER,
  getRouletteColor,
  type PresentationPhase,
} from "@/lib/renderer/types";

interface PixiRouletteCanvasProps {
  pocket: number;
  phase: PresentationPhase;
  maxFps: 30 | 60;
  reducedMotion: boolean;
  onFallbackToSvg: (reason: string) => void;
}

const COLOR_MAP = {
  RED: 0xd9383a,
  BLACK: 0x1c2536,
  GREEN: 0x0f8a5f,
} as const;

export function PixiRouletteCanvas({
  pocket,
  phase,
  maxFps,
  reducedMotion,
  onFallbackToSvg,
}: PixiRouletteCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const targetAngleRef = useRef(computeRouletteTargetAngle(pocket));
  const targetColor = getRouletteColor(pocket);

  useEffect(() => {
    targetAngleRef.current = computeRouletteTargetAngle(pocket);
  }, [pocket]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const controller = createPixiTeardownController();
    let rafRotate = 0;

    async function mountPixi() {
      try {
        const PIXI = await import("pixi.js");
        if (controller.isDisposed() || !container) return;

        const cfg = resolvePixiRuntimeConfig({ maxFps });
        const app = new PIXI.Application();
        await app.init({
          width: 240,
          height: 240,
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

        app.canvas.setAttribute("data-testid", "pixi-roulette-canvas");
        app.canvas.setAttribute("aria-label", `Roleta WebGL parada na casa ${pocket} (${targetColor})`);
        container.replaceChildren(app.canvas);

        const wheel = new PIXI.Container();
        wheel.x = 120;
        wheel.y = 120;

        const segments = EUROPEAN_ROULETTE_WHEEL_ORDER.length;
        const stepRad = (Math.PI * 2) / segments;
        const ring = new PIXI.Graphics();

        EUROPEAN_ROULETTE_WHEEL_ORDER.forEach((num, idx) => {
          const start = idx * stepRad - stepRad / 2 - Math.PI / 2;
          const end = start + stepRad;
          const hex = COLOR_MAP[getRouletteColor(num)];
          ring.moveTo(0, 0).arc(0, 0, 102, start, end).closePath().fill(hex);
          ring.stroke({ width: 1, color: 0xe2e8f0, alpha: 0.35 });
        });

        ring.circle(0, 0, 56).fill(0x0b1220);
        ring.circle(0, 0, 56).stroke({ width: 2, color: 0x38bdf8, alpha: 0.7 });
        wheel.addChild(ring);

        const pointer = new PIXI.Graphics();
        pointer.moveTo(120, 18).lineTo(112, 4).lineTo(128, 4).closePath().fill(0xfbbf24);

        const centerText = new PIXI.Text({
          text: String(pocket),
          style: { fill: 0xf8fafc, fontSize: 28, fontWeight: "700", fontFamily: "monospace" },
        });
        centerText.anchor.set(0.5);
        centerText.x = 120;
        centerText.y = 120;

        app.stage.addChild(wheel, pointer, centerText);

        const targetRad = -((targetAngleRef.current * Math.PI) / 180);
        if (reducedMotion || phase !== "TRANSITIONING") {
          wheel.rotation = targetRad;
        } else {
          const startRad = targetRad - Math.PI * 2;
          let progress = 0;
          const animate = () => {
            if (controller.isDisposed()) return;
            progress = Math.min(1, progress + 0.05);
            const eased = 1 - Math.pow(1 - progress, 3);
            wheel.rotation = startRad + (targetRad - startRad) * eased;
            if (progress < 1) {
              rafRotate = requestAnimationFrame(animate);
            }
          };
          rafRotate = requestAnimationFrame(animate);
        }
      } catch {
        if (!controller.isDisposed()) {
          onFallbackToSvg("Inicialização WebGL indisponível neste dispositivo — exibindo SVG acessível.");
        }
      }
    }

    void mountPixi();

    return () => {
      if (rafRotate) cancelAnimationFrame(rafRotate);
      controller.dispose();
    };
  }, [maxFps, onFallbackToSvg, phase, pocket, reducedMotion, targetColor]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        ref={hostRef}
        className="flex h-[240px] w-[240px] items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]"
      />
      <p className="font-mono text-sm font-semibold">
        Casa exibida (PixiJS v8): {pocket} ({targetColor}) · {computeRouletteTargetAngle(pocket)}°
      </p>
    </div>
  );
}
