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

export type CrashSceneStatus = "countdown" | "idle" | "flying" | "cashed" | "crashed";

export interface CrashGameCanvasProps {
  status: CrashSceneStatus;
  countdownMs?: number;
  countdownTotalMs?: number;
  betQueued?: boolean;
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
 * Motor gráfico Canvas 2D 60fps desacoplado do React (Obsidian + Dourado + Esmeralda).
 * Desenha malha de radar sutil, foguete dourado/esmeralda, curva parabólica esmeralda-dourada,
 * chama propulsora, partículas aditivas e explosão no crash sem re-render React por frame.
 */
export function CrashGameCanvas({
  status,
  countdownMs = 0,
  countdownTotalMs = 5000,
  betQueued = false,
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
    let height = Math.max(240, wrap.clientHeight || 380);

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      width = Math.max(300, wrap.clientWidth || 640);
      height = Math.max(240, wrap.clientHeight || 380);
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
        const speed = 1.6 + Math.random() * 4.4;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 28 + Math.random() * 24,
          r: 1.8 + Math.random() * 3.0,
          color: i % 3 === 0 ? "#FFFBEB" : color,
        });
      }
    };

    /** Foguete NobreBet dourado e esmeralda com chama propulsora */
    const drawRocket = (x: number, y: number, angleRad: number, now: number, activeFlame: boolean) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angleRad);

      // Chama propulsora pulsante
      const flameLen = activeFlame ? 22 + Math.sin(now * 0.045) * 6 : 12 + Math.sin(now * 0.025) * 3;
      const flameGrad = ctx.createLinearGradient(-16, 0, -16 - flameLen, 0);
      flameGrad.addColorStop(0, "#FFFBEB");
      flameGrad.addColorStop(0.35, "#F5C869");
      flameGrad.addColorStop(0.75, "#F97316");
      flameGrad.addColorStop(1, "rgba(249,115,22,0)");
      ctx.fillStyle = flameGrad;
      ctx.beginPath();
      ctx.moveTo(-14, -5.5);
      ctx.quadraticCurveTo(-18 - flameLen * 0.6, 0, -16 - flameLen, 0);
      ctx.quadraticCurveTo(-18 - flameLen * 0.6, 0, -14, 5.5);
      ctx.closePath();
      ctx.fill();

      // Aletas laterais esmeralda com contorno dourado
      ctx.fillStyle = "#10B981";
      ctx.strokeStyle = "#F5C869";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-6, -6);
      ctx.lineTo(-17, -14);
      ctx.lineTo(-13, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-6, 6);
      ctx.lineTo(-17, 14);
      ctx.lineTo(-13, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Corpo dourado metálico do foguete
      const bodyGrad = ctx.createLinearGradient(-14, -9, 16, 9);
      bodyGrad.addColorStop(0, "#7A4A1E");
      bodyGrad.addColorStop(0.35, "#E4B779");
      bodyGrad.addColorStop(0.65, "#FFFBEB");
      bodyGrad.addColorStop(1, "#B88245");
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = "#FDE68A";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.quadraticCurveTo(12, -9.5, -13, -7);
      ctx.lineTo(-15, 0);
      ctx.lineTo(-13, 7);
      ctx.quadraticCurveTo(12, 9.5, 22, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Ponta esmeralda luminosa
      ctx.fillStyle = "#34D399";
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.quadraticCurveTo(16, -5.5, 10, -6.2);
      ctx.lineTo(10, 6.2);
      ctx.quadraticCurveTo(16, 5.5, 22, 0);
      ctx.closePath();
      ctx.fill();

      // Escotilha circular esmeralda-vidro
      ctx.fillStyle = "#064E3B";
      ctx.strokeStyle = "#FDE68A";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(1, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#6EE7B7";
      ctx.beginPath();
      ctx.arc(2.2, -1, 1.4, 0, Math.PI * 2);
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

      if (multElRef.current) {
        const formatted = formatMultiplierX100(displayX100);
        if (multElRef.current.textContent !== formatted) {
          multElRef.current.textContent = formatted;
        }
      }

      if (prevStatus !== p.status) {
        if (p.status === "crashed" && !p.reducedMotion) {
          spawnBurst(lastDrawnX || width * 0.6, lastDrawnY || height * 0.4, "#F43F5E", 30);
        } else if (p.status === "cashed" && !p.reducedMotion) {
          spawnBurst(lastDrawnX || width * 0.6, lastDrawnY || height * 0.4, "#34D399", 22);
        }
        prevStatus = p.status;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Fundo Obsídio com névoa esmeralda-dourada
      const bg = ctx.createRadialGradient(width * 0.54, height * 0.48, 16, width * 0.54, height * 0.48, width * 0.78);
      bg.addColorStop(0, p.status === "crashed" ? "#261217" : "#10211D");
      bg.addColorStop(0.55, "#0D1317");
      bg.addColorStop(1, "#090B0E");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Malha de radar concêntrica sutil (esmeralda/dourado)
      const radarX = (box.left + box.right) * 0.52;
      const radarY = (box.top + box.bottom) * 0.52;
      const maxRadarR = Math.min(width, height) * 0.46;
      ctx.strokeStyle = "rgba(52, 211, 153, 0.09)";
      ctx.lineWidth = 1;
      for (let i = 1; i <= 4; i += 1) {
        ctx.beginPath();
        ctx.arc(radarX, radarY, (maxRadarR * i) / 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Linhas radiais do radar
      ctx.strokeStyle = "rgba(228, 183, 121, 0.05)";
      for (let a = 0; a < 8; a += 1) {
        const ang = (Math.PI * a) / 4;
        ctx.beginPath();
        ctx.moveTo(radarX, radarY);
        ctx.lineTo(radarX + Math.cos(ang) * maxRadarR, radarY + Math.sin(ang) * maxRadarR);
        ctx.stroke();
      }

      // Estrelas em parallax sutil
      const starShift = p.reducedMotion || p.status !== "flying" ? 0 : (elapsedMs * 0.018) % width;
      ctx.fillStyle = "rgba(253, 230, 138, 0.5)";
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
        ctx.strokeStyle = "rgba(184, 184, 184, 0.07)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(box.left, pt.y);
        ctx.lineTo(box.right, pt.y);
        ctx.stroke();

        ctx.fillStyle = "rgba(184, 184, 184, 0.62)";
        ctx.fillText(formatMultiplierX100(tick), box.left - 8, pt.y);
      }

      ctx.strokeStyle = "rgba(228, 183, 121, 0.28)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(box.left, box.top);
      ctx.lineTo(box.left, box.bottom);
      ctx.lineTo(box.right, box.bottom);
      ctx.stroke();

      // 3. Curva parabólica esmeralda-dourada + foguete
      if ((p.status === "flying" || p.status === "cashed" || p.status === "crashed") && elapsedMs > 0) {
        const steps = 48;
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

        // Preenchimento translúcido esmeralda-dourado sob a curva
        const areaGrad = ctx.createLinearGradient(box.left, box.bottom, tip.x, tip.y);
        if (isCrashed) {
          areaGrad.addColorStop(0, "rgba(244, 63, 94, 0.04)");
          areaGrad.addColorStop(1, "rgba(244, 63, 94, 0.32)");
        } else {
          areaGrad.addColorStop(0, "rgba(16, 185, 129, 0.08)");
          areaGrad.addColorStop(0.6, "rgba(52, 211, 153, 0.24)");
          areaGrad.addColorStop(1, "rgba(245, 200, 105, 0.34)");
        }
        ctx.fillStyle = areaGrad;
        ctx.beginPath();
        ctx.moveTo(box.left, box.bottom);
        for (const pt of pts) ctx.lineTo(pt.x, pt.y);
        ctx.lineTo(tip.x, box.bottom);
        ctx.closePath();
        ctx.fill();

        // Linha brilhante esmeralda -> dourado -> marfim
        const lineGrad = ctx.createLinearGradient(box.left, box.bottom, tip.x, tip.y);
        if (isCrashed) {
          lineGrad.addColorStop(0, "#FB7185");
          lineGrad.addColorStop(1, "#F43F5E");
        } else {
          lineGrad.addColorStop(0, "#34D399");
          lineGrad.addColorStop(0.55, "#A7F3D0");
          lineGrad.addColorStop(1, "#FDE68A");
        }
        ctx.save();
        ctx.strokeStyle = lineGrad;
        ctx.shadowColor = isCrashed ? "#F43F5E" : "#34D399";
        ctx.shadowBlur = 16;
        ctx.lineWidth = 3.4;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
        ctx.restore();

        // Partículas de propulsão em voo
        if (p.status === "flying" && !p.reducedMotion && particles.length < 95) {
          particles.push({
            x: tip.x - Math.cos(angle) * 16,
            y: tip.y - Math.sin(angle) * 16,
            vx: -Math.cos(angle) * (1.3 + Math.random() * 1.6) + (Math.random() - 0.5) * 0.7,
            vy: -Math.sin(angle) * (1.3 + Math.random() * 1.6) + (Math.random() - 0.5) * 0.7,
            life: 0,
            maxLife: 18 + Math.random() * 16,
            r: 1.6 + Math.random() * 2.4,
            color: Math.random() < 0.45 ? "#FDE68A" : "#34D399",
          });
        }

        if (!isCrashed) {
          drawRocket(tip.x, tip.y, angle, now, p.status === "flying");
        }
      } else {
        // Foguete na base de lançamento durante COUNTDOWN / IDLE
        const padX = box.left + 44;
        const padY = box.bottom - 26 + (p.reducedMotion ? 0 : Math.sin(now * 0.005) * 2.5);
        lastDrawnX = padX;
        lastDrawnY = padY;
        drawRocket(padX, padY, -Math.PI / 2, now, p.status === "countdown");
      }

      // 4. Onda de choque (crash / cashout)
      const ringElapsed = now - burstRingAt;
      if (burstRingAt > 0 && ringElapsed < 360) {
        const t = ringElapsed / 360;
        ctx.save();
        ctx.strokeStyle = burstRingColor;
        ctx.globalAlpha = 1 - t;
        ctx.lineWidth = 2.6 * (1 - t);
        ctx.beginPath();
        ctx.arc(burstX, burstY, 10 + t * 62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 5. Partículas aditivas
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

  const progress = Math.max(0, Math.min(1, countdownMs / Math.max(1, countdownTotalMs)));
  const ringR = 68;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - progress);
  const secondsLabel = `${Math.max(1, Math.ceil(countdownMs / 1000))}s`;

  return (
    <div
      ref={wrapRef}
      className="relative flex-1 min-h-[260px] w-full overflow-hidden rounded-2xl border border-[#E4B779]/40 bg-[#090B0E] shadow-[inset_0_0_40px_rgba(16,185,129,0.08)]"
      data-testid="crash-canvas-stage"
    >
      {/* Cantoneiras douradas */}
      <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-10 h-4 w-4 rounded-tl-2xl border-t-2 border-l-2 border-[#E4B779]" />
      <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 z-10 h-4 w-4 rounded-tr-2xl border-t-2 border-r-2 border-[#E4B779]" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 z-10 h-4 w-4 rounded-bl-2xl border-b-2 border-l-2 border-[#E4B779]" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 z-10 h-4 w-4 rounded-br-2xl border-b-2 border-r-2 border-[#E4B779]" />

      <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />

      {/* Overlay central: Card/Anel Dourado-Esmeralda 5s durante COUNTDOWN ou Multiplicador em VOO */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
        {status === "countdown" ? (
          <div className="flex flex-col items-center gap-3" data-testid="crash-countdown-ring">
            <div className="relative flex h-40 w-40 items-center justify-center rounded-full bg-[#0B0E14]/90 shadow-[0_0_40px_rgba(16,185,129,0.22),0_0_24px_rgba(245,200,105,0.22)]">
              <svg className="h-40 w-40 -rotate-90" viewBox="0 0 160 160" aria-hidden="true">
                <defs>
                  <linearGradient id="nb-cd-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#34D399" />
                    <stop offset="55%" stopColor="#F5C869" />
                    <stop offset="100%" stopColor="#FDE68A" />
                  </linearGradient>
                </defs>
                <circle cx="80" cy="80" r={ringR} fill="rgba(11,14,20,0.88)" stroke="rgba(228,183,121,0.18)" strokeWidth="6" />
                <circle cx="80" cy="80" r={ringR - 8} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
                <circle
                  cx="80"
                  cy="80"
                  r={ringR}
                  fill="none"
                  stroke="url(#nb-cd-grad)"
                  strokeWidth="6.5"
                  strokeLinecap="round"
                  strokeDasharray={ringC}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center px-6">
                <span className="text-[9px] font-bold uppercase leading-tight tracking-[0.16em] text-[#F2EDE7]/80">
                  Próxima rodada
                </span>
                <span
                  className="mt-0.5 text-4xl font-black tabular-nums leading-none text-[#FDE68A] drop-shadow-[0_0_14px_rgba(245,200,105,0.45)]"
                  data-testid="crash-countdown-timer"
                >
                  {secondsLabel}
                </span>
              </div>
            </div>
            <span
              className={
                betQueued
                  ? "rounded-full border border-[#34D399]/60 bg-[#10B981]/20 px-4 py-1 text-xs font-bold text-[#6EE7B7] shadow-[0_0_16px_rgba(16,185,129,0.25)]"
                  : "rounded-full border border-[#E4B779]/35 bg-[#0B0E14]/85 px-4 py-1 text-xs font-semibold text-[#B8B8B8]"
              }
            >
              {betQueued ? "✓ Aposta na fila · decolando em breve" : "Aguardando apostas..."}
            </span>
            <span ref={multElRef} data-testid="aviador-multiplier" className="sr-only">
              {formatMultiplierX100(staticX100)}
            </span>
          </div>
        ) : (
          <>
            <span
              className="mb-1 rounded-full border border-[#E4B779]/50 bg-[#0B0D12]/82 px-3.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#FDE68A]"
              data-testid="crash-status-badge"
            >
              {plaqueLabel}
            </span>
            <span
              ref={multElRef}
              data-testid="aviador-multiplier"
              className={
                status === "crashed"
                  ? "text-5xl font-black tabular-nums tracking-tight text-[#F43F5E] drop-shadow-[0_0_24px_rgba(244,63,94,0.5)] sm:text-6xl"
                  : status === "cashed"
                    ? "text-5xl font-black tabular-nums tracking-tight text-[#34D399] drop-shadow-[0_0_26px_rgba(52,211,153,0.55)] sm:text-6xl"
                    : "text-5xl font-black tabular-nums tracking-tight text-[#F2EDE7] drop-shadow-[0_0_24px_rgba(228,183,121,0.4)] sm:text-6xl"
              }
            >
              {formatMultiplierX100(staticX100)}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
