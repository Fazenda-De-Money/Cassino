"use client";

import { Flame, Sparkles, Trophy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";

export interface WinCelebrationOverlayProps {
  triggerKey: string | number | null;
  payoutMinor: number;
  multiplierRatio: number;
  reducedMotion: boolean;
}

interface FireworkSpark {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
}

interface FireworkBurst {
  startX: number;
  startY: number;
  cx: number;
  cy: number;
  launchSec: number;
  startSec: number;
  durSec: number;
  color: string;
  sparks: FireworkSpark[];
}

interface GoldCoin {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  vPhase: number;
  color: string;
}

const FIREWORK_PALETTE = ["#fde047", "#f59e0b", "#34d399", "#fef9c3", "#fb923c", "#4ade80"] as const;
const BURST_CENTERS = [
  [0.18, 0.24],
  [0.82, 0.26],
  [0.2, 0.74],
  [0.8, 0.72],
  [0.5, 0.16],
  [0.14, 0.5],
  [0.86, 0.52],
  [0.5, 0.84],
] as const;

function buildFireworks(burstCount: number): FireworkBurst[] {
  const bursts: FireworkBurst[] = [];
  for (let b = 0; b < burstCount; b += 1) {
    const [cx, cy] = BURST_CENTERS[b % BURST_CENTERS.length]!;
    const mainColor = FIREWORK_PALETTE[b % FIREWORK_PALETTE.length]!;
    const sparks: FireworkSpark[] = [];
    const sparkCount = 28;
    for (let s = 0; s < sparkCount; s += 1) {
      const ang = (s * Math.PI * 2) / sparkCount + (b % 3) * 0.11;
      const spd = 2.8 + ((s * 5 + b * 3) % 9) * 0.48;
      sparks.push({
        x: cx,
        y: cy,
        prevX: cx,
        prevY: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.62,
        color: s % 3 === 0 ? "#fef9c3" : mainColor,
        size: 1.9 + (s % 3) * 0.85,
      });
    }
    const startSec = b * 0.3;
    bursts.push({
      startX: cx + ((b % 2 === 0 ? -1 : 1) * 0.04),
      startY: 0.9,
      cx,
      cy,
      launchSec: Math.max(0, startSec - 0.16),
      startSec,
      durSec: 1.2,
      color: mainColor,
      sparks,
    });
  }
  return bursts;
}

function buildGoldCoins(count: number): GoldCoin[] {
  const list: GoldCoin[] = [];
  for (let i = 0; i < count; i += 1) {
    const ang = -Math.PI / 2 + Math.sin(i * 1.93) * 1.15;
    const speed = 2.8 + ((i * 7) % 10) * 0.44;
    list.push({
      x: 0.5 + Math.cos(i * 2.1) * 0.08,
      y: 0.56 + Math.sin(i * 1.3) * 0.04,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed - 1.5,
      radius: 5.5 + (i % 4) * 1.4,
      phase: i * 0.7,
      vPhase: 0.14 + (i % 4) * 0.03,
      color: i % 5 === 0 ? "#34d399" : "#facc15",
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
  const [popScale, setPopScale] = useState(1);

  useEffect(() => {
    if (!triggerKey || payoutMinor <= 0) return;
    let rafId = 0;
    const isHigh = multiplierRatio >= 2;
    const isMega = multiplierRatio >= 5;
    const bursts = reducedMotion ? [] : buildFireworks(isMega ? 9 : isHigh ? 7 : 5);
    const coins = reducedMotion ? [] : buildGoldCoins(isMega ? 56 : isHigh ? 42 : 32);
    const startTs = performance.now();
    const durationMs = reducedMotion ? 1600 : isMega ? 3800 : isHigh ? 3200 : 2550;

    const showTimer = window.setTimeout(() => {
      setVisibleKey(triggerKey);
      setDisplayMinor(reducedMotion ? payoutMinor : 0);
      setPopScale(1);
    }, 0);

    const frame = (now: number) => {
      const elapsedSec = (now - startTs) / 1000;
      const t = Math.min(1, (now - startTs) / durationMs);

      const countP = Math.min(1, elapsedSec / 0.85);
      const easedCount = 1 - Math.pow(1 - countP, 3);
      setDisplayMinor(Math.round(payoutMinor * easedCount));

      // Pop elástico inicial + pulsar suave
      const enterScale =
        elapsedSec < 0.22
          ? 0.78 + (elapsedSec / 0.22) * 0.28
          : elapsedSec < 0.36
            ? 1.06 - ((elapsedSec - 0.22) / 0.14) * 0.06
            : 1 + Math.sin(elapsedSec * 6.5) * 0.016;
      setPopScale(enterScale);

      const canvas = canvasRef.current;
      if (canvas && !reducedMotion) {
        const ctx = canvas.getContext?.("2d");
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);
          ctx.save();
          ctx.globalCompositeOperation = "lighter";

          // 1. Raios luminosos volumétricos giratórios atrás do card
          const rayCount = 14;
          const cx = w * 0.5;
          const cy = h * 0.5;
          const fadeGlobal = t > 0.86 ? Math.max(0, 1 - (t - 0.86) / 0.14) : 1;
          for (let r = 0; r < rayCount; r += 1) {
            const a0 = (r * Math.PI * 2) / rayCount + elapsedSec * 0.55;
            const a1 = a0 + 0.15;
            const len = Math.max(w, h) * 0.72;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(a0) * len, cy + Math.sin(a0) * len);
            ctx.lineTo(cx + Math.cos(a1) * len, cy + Math.sin(a1) * len);
            ctx.closePath();
            ctx.fillStyle =
              r % 2 === 0
                ? `rgba(253, 224, 71, ${(0.14 * fadeGlobal).toFixed(3)})`
                : `rgba(52, 211, 153, ${(0.12 * fadeGlobal).toFixed(3)})`;
            ctx.fill();
          }

          // 2. Foguetes subindo + estouro de fogos com anéis duplos e flash luminoso
          for (const burst of bursts) {
            if (elapsedSec >= burst.launchSec && elapsedSec < burst.startSec) {
              const lt = (elapsedSec - burst.launchSec) / Math.max(0.01, burst.startSec - burst.launchSec);
              const rx0 = (burst.startX + (burst.cx - burst.startX) * Math.max(0, lt - 0.2)) * w;
              const ry0 = (burst.startY + (burst.cy - burst.startY) * Math.max(0, lt - 0.2)) * h;
              const rx1 = (burst.startX + (burst.cx - burst.startX) * lt) * w;
              const ry1 = (burst.startY + (burst.cy - burst.startY) * lt) * h;
              ctx.beginPath();
              ctx.moveTo(rx0, ry0);
              ctx.lineTo(rx1, ry1);
              ctx.strokeStyle = "#fef08a";
              ctx.globalAlpha = 0.85 * fadeGlobal;
              ctx.lineWidth = 2.6;
              ctx.stroke();
            }

            const localSec = elapsedSec - burst.startSec;
            if (localSec < 0 || localSec > burst.durSec) continue;
            const bt = localSec / burst.durSec;
            const bx = burst.cx * w;
            const by = burst.cy * h;

            if (bt < 0.2) {
              const flashAlpha = (1 - bt / 0.2) * 0.65 * fadeGlobal;
              ctx.beginPath();
              ctx.arc(bx, by, 22 * (1 - bt * 2), 0, Math.PI * 2);
              ctx.fillStyle = "#fef9c3";
              ctx.globalAlpha = flashAlpha;
              ctx.fill();
            }

            if (bt < 0.38) {
              ctx.beginPath();
              ctx.arc(bx, by, bt * 175, 0, Math.PI * 2);
              ctx.strokeStyle = burst.color;
              ctx.globalAlpha = (1 - bt / 0.38) * 0.62 * fadeGlobal;
              ctx.lineWidth = 3;
              ctx.stroke();

              ctx.beginPath();
              ctx.arc(bx, by, bt * 110, 0, Math.PI * 2);
              ctx.strokeStyle = "#fef9c3";
              ctx.globalAlpha = (1 - bt / 0.38) * 0.45 * fadeGlobal;
              ctx.lineWidth = 1.8;
              ctx.stroke();
            }

            const sparkAlpha = Math.max(0, (1 - Math.pow(bt, 1.65)) * fadeGlobal);
            for (const sp of burst.sparks) {
              sp.prevX = sp.x;
              sp.prevY = sp.y;
              sp.x += sp.vx / w;
              sp.y += sp.vy / h;
              sp.vx *= 0.975;
              sp.vy = sp.vy * 0.975 + 0.075;

              ctx.beginPath();
              ctx.moveTo(sp.prevX * w, sp.prevY * h);
              ctx.lineTo(sp.x * w, sp.y * h);
              ctx.strokeStyle = sp.color;
              ctx.globalAlpha = sparkAlpha;
              ctx.lineWidth = sp.size;
              ctx.stroke();

              ctx.beginPath();
              ctx.arc(sp.x * w, sp.y * h, sp.size * 0.72, 0, Math.PI * 2);
              ctx.fillStyle = "#fef9c3";
              ctx.globalAlpha = sparkAlpha * 0.9;
              ctx.fill();
            }
          }

          // 3. Moedas e brilhos girando em 3D
          for (const c of coins) {
            const px = c.x * w;
            const py = c.y * h;
            const rx = Math.max(1.2, Math.abs(Math.cos(c.phase)) * c.radius);
            ctx.beginPath();
            ctx.ellipse(px, py, rx, c.radius, 0.25, 0, Math.PI * 2);
            ctx.fillStyle = c.color;
            ctx.globalAlpha = Math.max(0, (1 - Math.pow(t, 2)) * fadeGlobal);
            ctx.fill();
            ctx.strokeStyle = "#fef9c3";
            ctx.lineWidth = 1;
            ctx.stroke();

            c.x += c.vx / Math.max(260, w);
            c.y += c.vy / Math.max(260, h);
            c.vy += 0.14;
            c.phase += c.vPhase;
          }

          // 4. Pulso luminoso dourado nas bordas da tela
          const edgeAlpha = (0.18 + Math.abs(Math.sin(elapsedSec * 7.5)) * 0.18) * fadeGlobal;
          ctx.lineWidth = 14;
          ctx.strokeStyle = "#facc15";
          ctx.globalAlpha = edgeAlpha;
          ctx.strokeRect(4, 4, w - 8, h - 8);
          ctx.restore();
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
    multiplierRatio >= 15
      ? "SUPER JACKPOT"
      : multiplierRatio >= 5
        ? "MEGA PRÊMIO"
        : multiplierRatio >= 2
          ? "GRANDE VITÓRIA"
          : "VITÓRIA";
  const multFormatted = `${multiplierRatio.toFixed(2).replace(".", ",")}×`;

  return (
    <div
      data-testid="win-celebration-overlay"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center overflow-hidden rounded-2xl bg-black/50 pb-24 sm:pb-28"
    >
      {!reducedMotion && (
        <canvas
          ref={canvasRef}
          width={640}
          height={640}
          className="absolute inset-0 h-full w-full"
        />
      )}
      <div
        style={{ transform: `scale(${popScale.toFixed(3)})` }}
        className="relative flex min-w-[238px] flex-col items-center gap-1.5 rounded-3xl border-2 border-[#fde047] bg-gradient-to-b from-[#173b27]/95 via-[#0b1f14]/95 to-[#06110b]/95 px-7 py-5 text-center shadow-[0_0_55px_rgba(250,204,21,0.58),0_0_28px_rgba(16,185,129,0.5)] ring-1 ring-[#fef08a]/40 backdrop-blur-md"
      >
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#fde047]/45 bg-[#fde047]/15 px-3 py-0.5 text-[11px] font-black uppercase tracking-[0.14em] text-[#fde047]">
          {multiplierRatio >= 5 ? (
            <Trophy className="h-4 w-4 text-[#facc15]" />
          ) : multiplierRatio >= 2 ? (
            <Flame className="h-4 w-4 text-[#fb923c]" />
          ) : (
            <Sparkles className="h-4 w-4 text-[#34d399]" />
          )}
          <span>{tierTitle}</span>
        </div>
        <strong className="font-mono text-3xl font-black tracking-tight tabular-nums text-[#fef08a] drop-shadow-[0_2px_12px_rgba(250,204,21,0.55)] sm:text-4xl">
          +{formatFcredMinor(displayMinor)}
        </strong>
        <span className="rounded-full border border-[#34d399]/55 bg-[#123d28] px-3 py-0.5 font-mono text-xs font-black text-[#86efac]">
          {multFormatted}
        </span>
      </div>
    </div>
  );
}
