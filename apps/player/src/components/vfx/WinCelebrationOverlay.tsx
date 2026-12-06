"use client";

import { Sparkles, Trophy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";

export interface WinCelebrationOverlayProps {
  triggerKey: string | number | null;
  payoutMinor: number;
  multiplierRatio: number;
  reducedMotion: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  color: string;
  alpha: number;
}

function buildParticles(count: number): Particle[] {
  const palette = ["#facc15", "#16b364", "#fde68a", "#34d399", "#f59e0b"];
  const list: Particle[] = [];
  for (let i = 0; i < count; i += 1) {
    // Distribuição determinística em leque sem Math.random
    const angle = -Math.PI / 2 + Math.sin(i * 1.73) * 1.15;
    const speed = 2.6 + ((i * 7) % 11) * 0.48;
    list.push({
      x: 0.5 + Math.cos(i * 2.17) * 0.08,
      y: 0.56 + Math.sin(i * 1.41) * 0.04,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.2,
      size: 4 + (i % 5) * 1.5,
      rot: i * 0.5,
      vRot: ((i % 2 === 0 ? 1 : -1) * (0.06 + (i % 4) * 0.03)),
      color: palette[i % palette.length]!,
      alpha: 1,
    });
  }
  return list;
}

export function WinCelebrationOverlay({
  triggerKey,
  payoutMinor,
  multiplierRatio,
  reducedMotion,
}: WinCelebrationOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visibleKey, setVisibleKey] = useState<string | number | null>(null);
  const [displayMinor, setDisplayMinor] = useState(0);

  useEffect(() => {
    if (!triggerKey || payoutMinor <= 0) return;
    let rafId = 0;
    const particles = reducedMotion ? [] : buildParticles(multiplierRatio >= 5 ? 68 : 38);
    const startTs = performance.now();
    const durationMs = reducedMotion ? 1400 : 2250;

    const showTimer = window.setTimeout(() => {
      setVisibleKey(triggerKey);
      setDisplayMinor(reducedMotion ? payoutMinor : 0);
    }, 0);

    const frame = (now: number) => {
      const elapsed = now - startTs;
      const t = Math.min(1, elapsed / durationMs);

      // Contador de prêmio subindo até payoutMinor nos primeiros 720ms
      const countP = reducedMotion ? 1 : Math.min(1, elapsed / 720);
      const easedCount = 1 - Math.pow(1 - countP, 3);
      setDisplayMinor(Math.round(payoutMinor * easedCount));

      const canvas = canvasRef.current;
      if (canvas && !reducedMotion) {
        const ctx = canvas.getContext?.("2d");
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);
          for (const pt of particles) {
            const px = pt.x * w;
            const py = pt.y * h;
            ctx.save();
            ctx.globalAlpha = Math.max(0, 1 - Math.pow(t, 2.1));
            ctx.translate(px, py);
            ctx.rotate(pt.rot);
            ctx.fillStyle = pt.color;
            ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.72);
            ctx.restore();
            pt.x += pt.vx / Math.max(240, w);
            pt.y += pt.vy / Math.max(180, h);
            pt.vy += 0.14;
            pt.rot += pt.vRot;
          }
        }
      }

      if (t < 1) {
        rafId = requestAnimationFrame(frame);
      } else {
        setVisibleKey(null);
      }
    };

    if (!reducedMotion) {
      rafId = requestAnimationFrame(frame);
    } else {
      const hideTimer = window.setTimeout(() => setVisibleKey(null), durationMs);
      return () => {
        window.clearTimeout(showTimer);
        window.clearTimeout(hideTimer);
      };
    }

    return () => {
      window.clearTimeout(showTimer);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [multiplierRatio, payoutMinor, reducedMotion, triggerKey]);

  if (!triggerKey || payoutMinor <= 0 || visibleKey !== triggerKey) {
    return null;
  }

  const tierTitle =
    multiplierRatio >= 15 ? "SUPER JACKPOT" : multiplierRatio >= 5 ? "GRANDE PRÊMIO" : "VITÓRIA";
  const multFormatted = `${multiplierRatio.toFixed(2).replace(".", ",")}×`;

  return (
    <div
      data-testid="win-celebration-overlay"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center overflow-hidden rounded-2xl"
    >
      {!reducedMotion && (
        <canvas
          ref={canvasRef}
          width={560}
          height={360}
          className="absolute inset-0 h-full w-full"
        />
      )}
      <div className="relative flex flex-col items-center gap-1 rounded-2xl border-2 border-[#facc15]/85 bg-[#091b12]/90 px-6 py-4 text-center shadow-[0_0_40px_rgba(22,179,100,0.55)] backdrop-blur-sm">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.14em] text-[#fde047]">
          {multiplierRatio >= 5 ? (
            <Trophy className="h-4 w-4 text-[#facc15]" />
          ) : (
            <Sparkles className="h-4 w-4 text-[#34d399]" />
          )}
          <span>{tierTitle}</span>
        </div>
        <strong className="font-mono text-2xl font-black tracking-tight tabular-nums text-[#4ade80] sm:text-3xl">
          +{formatFcredMinor(displayMinor)}
        </strong>
        <span className="rounded-full bg-[#e5b54d]/20 px-2.5 py-0.5 font-mono text-xs font-black text-[#fde68a]">
          {multFormatted}
        </span>
      </div>
    </div>
  );
}
