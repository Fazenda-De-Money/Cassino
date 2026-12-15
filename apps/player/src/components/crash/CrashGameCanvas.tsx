"use client";

import { useEffect, useRef } from "react";
import type { AviadorRoundView } from "@/lib/aviador/contracts";
import {
  AVIADOR_DEFAULT_GROWTH_PER_MS,
  chartPoint,
  chartScaleFor,
  formatMultiplierX100,
  multiplierX100At,
  yAxisTicksX100,
  type ChartBox,
} from "@/lib/aviador/flight-math";

export type CrashSceneStatus = "idle" | "flying" | "cashed" | "crashed";

export interface CrashGameCanvasProps {
  status: CrashSceneStatus;
  liveRound: AviadorRoundView | null;
  resolvedRound: AviadorRoundView | null;
  serverElapsedMs: (view: AviadorRoundView) => number;
  plaqueLabel: string;
  reducedMotion: boolean;
  onPitch?: (ratio: number) => void;
  onLiveMultiplier?: (x100: number) => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  r: number;
  color: string;
}

const STARS: ReadonlyArray<readonly [number, number, number]> = [
  [0.06, 0.1, 1.2], [0.14, 0.24, 0.9], [0.22, 0.08, 1.4], [0.31, 0.19, 0.8],
  [0.42, 0.12, 1.1], [0.55, 0.26, 0.9], [0.64, 0.09, 1.3], [0.76, 0.21, 0.8],
  [0.85, 0.11, 1.2], [0.93, 0.27, 0.9], [0.18, 0.44, 0.7], [0.37, 0.38, 0.9],
  [0.59, 0.41, 0.8], [0.79, 0.36, 1.0], [0.91, 0.48, 0.7], [0.09, 0.56, 0.8],
];

/**
 * Motor gráfico Canvas 2D 60fps desacoplado do React.
 * Atualiza o canvas e o multiplicador via refs sem disparar setState a cada frame.
 */
export function CrashGameCanvas({
  status,
  liveRound,
  resolvedRound,
  serverElapsedMs,
  plaqueLabel,
  reducedMotion,
  onPitch,
  onLiveMultiplier,
}: CrashGameCanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const multElRef = useRef<HTMLSpanElement | null>(null);

  const propsRef = useRef({
    status,
    liveRound,
    resolvedRound,
    serverElapsedMs,
    reducedMotion,
    onPitch,
    onLiveMultiplier,
  });
  useEffect(() => {
    propsRef.current = {
      status,
      liveRound,
      resolvedRound,
      serverElapsedMs,
      reducedMotion,
      onPitch,
      onLiveMultiplier,
    };
  });

  // Valor estático/inicial para SSR e testes jsdom
  const staticX100 =
    status === "cashed"
      ? (resolvedRound?.cashoutX100 ?? resolvedRound?.currentX100 ?? 100)
      : status === "crashed"
        ? (resolvedRound?.crashX100 ?? resolvedRound?.currentX100 ?? 100)
        : 100;

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      return;
    }
    if (!ctx) return;

    let rafId = 0;
    let dpr = Math.min(2, window.devicePixelRatio || 1);
    let width = Math.max(300, wrap.clientWidth || 640);
    let height = Math.max(220, wrap.clientHeight || 360);

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      width = Math.max(300, wrap.clientWidth || 640);
      height = Math.max(220, wrap.clientHeight || 360);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };
    resize();

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    ro?.observe(wrap);

    const particles: Particle[] = [];
    let prevStatus: CrashSceneStatus = propsRef.current.status;
    let lastPitchAt = 0;
    let lastMultCbAt = 0;
    let lastDrawnX = 0;
    let lastDrawnY = 0;
    let burstRingAt = 0;
    let burstRingColor = "#E4B779";
    let burstX = width * 0.5;
    let burstY = height * 0.5;

    const spawnBurst = (x: number, y: number, color: string, count: number) => {
      burstRingAt = performance.now();
      burstRingColor = color;
      burstX = x;
      burstY = y;
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        const speed = 1.6 + Math.random() * 4.2;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 28 + Math.random() * 24,
          r: 1.8 + Math.random() * 2.8,
          color: i % 3 === 0 ? "#FFFBEB" : color,
        });
      }
    };

    const drawJet = (x: number, y: number, angleRad: number, isCashed: boolean) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angleRad);

      // Halo do propulsor
      const thruster = ctx.createRadialGradient(-18, 0, 1, -18, 0, 18);
      thruster.addColorStop(0, isCashed ? "rgba(74, 222, 128, 0.9)" : "rgba(253, 230, 138, 0.92)");
      thruster.addColorStop(0.5, isCashed ? "rgba(34, 197, 94, 0.4)" : "rgba(212, 155, 56, 0.45)");
      thruster.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = thruster;
      ctx.beginPath();
      ctx.arc(-18, 0, 18, 0, Math.PI * 2);
      ctx.fill();

      // Asa inferior
      ctx.fillStyle = "#7A4A1E";
      ctx.beginPath();
      ctx.moveTo(-8, 2);
      ctx.lineTo(-18, 12);
      ctx.lineTo(2, 5);
      ctx.closePath();
      ctx.fill();

      // Fuselagem grafite e bronze NobreBet
      const bodyGrad = ctx.createLinearGradient(-16, -8, 18, 8);
      bodyGrad.addColorStop(0, "#25282C");
      bodyGrad.addColorStop(0.55, "#B88245");
      bodyGrad.addColorStop(1, "#FDE68A");
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = "#FFFBEB";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.quadraticCurveTo(8, -7, -14, -5);
      ctx.lineTo(-18, -10);
      ctx.lineTo(-13, 0);
      ctx.lineTo(-18, 7);
      ctx.lineTo(-12, 5);
      ctx.quadraticCurveTo(8, 6, 20, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cockpit luminoso
      ctx.fillStyle = isCashed ? "#86EFAC" : "#FEF3C7";
      ctx.beginPath();
      ctx.ellipse(6, -1.5, 4.5, 2, -0.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const renderFrame = (now: number) => {
      const p = propsRef.current;
      const box: ChartBox = {
        left: 48,
        right: width - 22,
        top: 28,
        bottom: height - 28,
      };

      let elapsedMs = 0;
      let displayX100 = 100;
      const growth = p.liveRound?.growthPerMs ?? p.resolvedRound?.growthPerMs ?? AVIADOR_DEFAULT_GROWTH_PER_MS;

      if (p.status === "flying" && p.liveRound) {
        elapsedMs = Math.max(0, p.serverElapsedMs(p.liveRound));
        displayX100 = multiplierX100At(elapsedMs, growth);
        if (now - lastPitchAt > 110) {
          lastPitchAt = now;
          p.onPitch?.(displayX100 / 100);
        }
        if (now - lastMultCbAt > 80) {
          lastMultCbAt = now;
          p.onLiveMultiplier?.(displayX100);
        }
      } else if (p.status === "cashed" && p.resolvedRound) {
        elapsedMs = p.resolvedRound.resolvedAtMs ?? p.resolvedRound.elapsedMs;
        displayX100 = p.resolvedRound.cashoutX100 ?? p.resolvedRound.currentX100;
      } else if (p.status === "crashed" && p.resolvedRound) {
        elapsedMs = p.resolvedRound.crashAtMs ?? p.resolvedRound.elapsedMs;
        displayX100 = p.resolvedRound.crashX100 ?? p.resolvedRound.currentX100;
      }

      // Atualiza texto do multiplicador direto no DOM (zero re-render React)
      if (multElRef.current) {
        const formatted = formatMultiplierX100(displayX100);
        if (multElRef.current.textContent !== formatted) {
          multElRef.current.textContent = formatted;
        }
      }

      // Detecta transições de estado para disparar explosão/flash
      if (prevStatus !== p.status) {
        if (p.status === "crashed" && !p.reducedMotion) {
          spawnBurst(lastDrawnX || width * 0.6, lastDrawnY || height * 0.4, "#F43F5E", 28);
        } else if (p.status === "cashed" && !p.reducedMotion) {
          spawnBurst(lastDrawnX || width * 0.6, lastDrawnY || height * 0.4, "#4ADE80", 20);
        }
        prevStatus = p.status;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Fundo Obsidian Grafite + Ambient Gold Haze
      const bg = ctx.createRadialGradient(width * 0.52, height * 0.45, 16, width * 0.52, height * 0.45, width * 0.72);
      bg.addColorStop(0, p.status === "crashed" ? "#241318" : "#181B22");
      bg.addColorStop(1, "#0B0D12");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Estrelas em parallax sutil durante o voo
      const starShift = p.reducedMotion || p.status !== "flying" ? 0 : (elapsedMs * 0.018) % width;
      ctx.fillStyle = "rgba(253, 230, 138, 0.45)";
      for (const [sx, sy, sr] of STARS) {
        const x = ((sx * width - starShift) % width + width) % width;
        const y = sy * height;
        ctx.beginPath();
        ctx.arc(x, y, sr, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Grade de altitude e eixo Y dinâmico
      const scale = chartScaleFor(elapsedMs, displayX100);
      const ticks = yAxisTicksX100(scale.yMaxX100);
      ctx.font = '600 11px "Ubuntu Sans", "Noto Sans", system-ui, sans-serif';
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      for (const tick of ticks) {
        const pt = chartPoint(box, scale, 0, tick);
        ctx.strokeStyle = "rgba(184, 184, 184, 0.08)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(box.left, pt.y);
        ctx.lineTo(box.right, pt.y);
        ctx.stroke();

        ctx.fillStyle = "rgba(184, 184, 184, 0.58)";
        ctx.fillText(formatMultiplierX100(tick), box.left - 8, pt.y);
      }

      // Eixos principais
      ctx.strokeStyle = "rgba(228, 183, 121, 0.24)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(box.left, box.top);
      ctx.lineTo(box.left, box.bottom);
      ctx.lineTo(box.right, box.bottom);
      ctx.stroke();

      // 3. Curva de trajetória + área preenchida
      if (elapsedMs > 0 || p.status !== "idle") {
        const steps = 42;
        const pts: { x: number; y: number }[] = [];
        for (let i = 0; i <= steps; i += 1) {
          const t = (elapsedMs * i) / steps;
          const smoothX100 = Math.exp(t * growth) * 100;
          pts.push(chartPoint(box, scale, t, smoothX100));
        }

        const tip = pts[pts.length - 1] ?? { x: box.left, y: box.bottom };
        const prev = pts[Math.max(0, pts.length - 3)] ?? { x: box.left, y: box.bottom };
        const angle = Math.atan2(tip.y - prev.y, Math.max(1, tip.x - prev.x));
        lastDrawnX = tip.x;
        lastDrawnY = tip.y;

        const isCrashed = p.status === "crashed";
        const isCashed = p.status === "cashed";

        // Área preenchida sob a curva
        const areaGrad = ctx.createLinearGradient(0, tip.y, 0, box.bottom);
        if (isCrashed) {
          areaGrad.addColorStop(0, "rgba(244, 63, 94, 0.34)");
          areaGrad.addColorStop(1, "rgba(244, 63, 94, 0.02)");
        } else if (isCashed) {
          areaGrad.addColorStop(0, "rgba(74, 222, 128, 0.3)");
          areaGrad.addColorStop(1, "rgba(74, 222, 128, 0.02)");
        } else {
          areaGrad.addColorStop(0, "rgba(228, 183, 121, 0.34)");
          areaGrad.addColorStop(1, "rgba(184, 130, 69, 0.02)");
        }
        ctx.fillStyle = areaGrad;
        ctx.beginPath();
        ctx.moveTo(box.left, box.bottom);
        for (const pt of pts) ctx.lineTo(pt.x, pt.y);
        ctx.lineTo(tip.x, box.bottom);
        ctx.closePath();
        ctx.fill();

        // Linha brilhante da curva
        ctx.save();
        ctx.strokeStyle = isCrashed ? "#F43F5E" : isCashed ? "#4ADE80" : "#F5C869";
        ctx.shadowColor = isCrashed ? "#F43F5E" : isCashed ? "#4ADE80" : "#E4B779";
        ctx.shadowBlur = 14;
        ctx.lineWidth = 3.2;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
        ctx.restore();

        // Partículas de propulsão em voo
        if (p.status === "flying" && !p.reducedMotion && particles.length < 90) {
          particles.push({
            x: tip.x - Math.cos(angle) * 14,
            y: tip.y - Math.sin(angle) * 14,
            vx: -Math.cos(angle) * (1.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.6,
            vy: -Math.sin(angle) * (1.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.6,
            life: 0,
            maxLife: 18 + Math.random() * 14,
            r: 1.5 + Math.random() * 2.2,
            color: Math.random() < 0.4 ? "#FFFBEB" : "#E4B779",
          });
        }

        if (!isCrashed) {
          drawJet(tip.x, tip.y, angle, isCashed);
        }
      } else {
        // Estado idle: avião posicionado na pista pronto para decolar
        const idleX = box.left + 26;
        const idleY = box.bottom - 18 + (p.reducedMotion ? 0 : Math.sin(now * 0.004) * 3);
        lastDrawnX = idleX;
        lastDrawnY = idleY;
        drawJet(idleX, idleY, -0.14, false);
      }

      // 4. Onda de choque (crash ou cashout)
      const ringElapsed = now - burstRingAt;
      if (burstRingAt > 0 && ringElapsed < 360) {
        const t = ringElapsed / 360;
        ctx.save();
        ctx.strokeStyle = burstRingColor;
        ctx.globalAlpha = 1 - t;
        ctx.lineWidth = 2.5 * (1 - t);
        ctx.beginPath();
        ctx.arc(burstX, burstY, 10 + t * 58, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 5. Partículas (blend aditivo)
      if (particles.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = particles.length - 1; i >= 0; i -= 1) {
          const pt = particles[i];
          pt.life += 1;
          pt.x += pt.vx;
          pt.y += pt.vy;
          if (pt.life >= pt.maxLife) {
            particles.splice(i, 1);
            continue;
          }
          const alpha = 1 - pt.life / pt.maxLife;
          ctx.globalAlpha = alpha * 0.85;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.r * alpha, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, []);

  return (
    <div
      ref={wrapRef}
      className="relative flex-1 min-h-[240px] w-full overflow-hidden rounded-2xl border border-[#34383E] bg-[#0B0D12]"
      data-testid="crash-canvas-stage"
    >
      <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />

      {/* Overlay central do multiplicador em destaque (tabular-nums) */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
        <span
          className="mb-1 rounded-full border border-[rgba(228,183,121,0.38)] bg-[rgba(18,20,24,0.78)] px-3 py-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#E4B779]"
          data-testid="crash-status-badge"
        >
          {plaqueLabel}
        </span>
        <span
          ref={multElRef}
          data-testid="aviador-multiplier"
          className={
            status === "crashed"
              ? "font-extrabold tabular-nums tracking-tight text-[#F43F5E] drop-shadow-[0_0_24px_rgba(244,63,94,0.45)] text-5xl sm:text-6xl"
              : status === "cashed"
                ? "font-extrabold tabular-nums tracking-tight text-[#4ADE80] drop-shadow-[0_0_24px_rgba(74,222,128,0.45)] text-5xl sm:text-6xl"
                : "font-extrabold tabular-nums tracking-tight text-[#F2EDE7] drop-shadow-[0_0_24px_rgba(228,183,121,0.35)] text-5xl sm:text-6xl"
          }
        >
          {formatMultiplierX100(staticX100)}
        </span>
      </div>
    </div>
  );
}
