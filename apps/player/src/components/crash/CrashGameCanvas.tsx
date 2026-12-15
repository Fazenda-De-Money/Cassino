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

// 48 estrelas em 3 camadas de profundidade [xNorm, yNorm, radius, speedFactor, phase]
const STARS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [0.04, 0.08, 1.3, 1.0, 0.1], [0.11, 0.19, 0.9, 0.6, 1.2], [0.18, 0.07, 1.5, 1.3, 2.4],
  [0.25, 0.24, 0.8, 0.5, 0.8], [0.33, 0.11, 1.2, 1.0, 3.1], [0.41, 0.28, 1.0, 0.7, 1.9],
  [0.49, 0.09, 1.4, 1.2, 4.2], [0.57, 0.21, 0.9, 0.6, 0.5], [0.64, 0.12, 1.6, 1.4, 2.7],
  [0.72, 0.27, 0.8, 0.5, 3.8], [0.79, 0.08, 1.2, 1.0, 1.5], [0.87, 0.23, 1.0, 0.8, 5.1],
  [0.94, 0.14, 1.3, 1.1, 2.0], [0.07, 0.37, 0.9, 0.6, 4.4], [0.15, 0.46, 1.2, 0.9, 0.9],
  [0.23, 0.34, 0.8, 0.5, 3.3], [0.31, 0.49, 1.4, 1.2, 1.7], [0.39, 0.39, 0.9, 0.7, 5.5],
  [0.47, 0.52, 1.1, 0.8, 2.2], [0.55, 0.36, 1.5, 1.3, 0.3], [0.63, 0.48, 0.8, 0.5, 4.0],
  [0.71, 0.38, 1.2, 1.0, 1.1], [0.78, 0.51, 0.9, 0.6, 2.9], [0.86, 0.35, 1.3, 1.1, 4.7],
  [0.93, 0.44, 0.8, 0.5, 0.6], [0.05, 0.61, 1.1, 0.8, 3.5], [0.14, 0.72, 0.9, 0.6, 1.4],
  [0.22, 0.58, 1.4, 1.2, 5.0], [0.30, 0.69, 0.8, 0.5, 2.1], [0.38, 0.62, 1.2, 1.0, 0.7],
  [0.46, 0.74, 0.9, 0.7, 4.3], [0.54, 0.60, 1.3, 1.1, 1.8], [0.62, 0.71, 0.8, 0.5, 3.0],
  [0.70, 0.63, 1.5, 1.3, 5.2], [0.77, 0.73, 0.9, 0.6, 0.4], [0.85, 0.59, 1.1, 0.9, 2.6],
  [0.92, 0.68, 1.3, 1.1, 4.1], [0.09, 0.84, 0.8, 0.5, 1.3], [0.27, 0.82, 1.0, 0.8, 3.7],
  [0.44, 0.86, 0.9, 0.6, 0.2], [0.61, 0.83, 1.2, 1.0, 2.8], [0.76, 0.85, 0.8, 0.5, 4.9],
  [0.89, 0.81, 1.1, 0.9, 1.6], [0.19, 0.15, 0.7, 0.4, 3.9], [0.52, 0.17, 0.7, 0.4, 2.5],
  [0.68, 0.19, 1.0, 0.7, 0.9], [0.83, 0.16, 0.8, 0.5, 4.6], [0.35, 0.29, 0.7, 0.4, 1.0],
];

const MOON_CRATERS: ReadonlyArray<readonly [number, number, number]> = [
  [-0.28, -0.22, 0.18],
  [0.24, -0.14, 0.13],
  [-0.1, 0.24, 0.21],
  [0.32, 0.22, 0.11],
  [-0.38, 0.12, 0.09],
];

// Skyline urbano na base de lançamento: [xNorm, widthNorm, heightPx, windowCols]
const CITY_BUILDINGS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.01, 0.055, 62, 2], [0.07, 0.048, 86, 2], [0.125, 0.062, 54, 3],
  [0.195, 0.052, 98, 2], [0.255, 0.044, 68, 2], [0.305, 0.068, 112, 3],
  [0.38, 0.05, 76, 2], [0.438, 0.058, 92, 3], [0.502, 0.046, 60, 2],
  [0.555, 0.064, 108, 3], [0.625, 0.05, 74, 2], [0.682, 0.056, 94, 2],
  [0.744, 0.048, 66, 2], [0.798, 0.062, 104, 3], [0.866, 0.052, 80, 2],
  [0.924, 0.066, 58, 3],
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
    let moonLandingStartAt = 0;
    let moonLandingFromX = 0;
    let moonLandingFromY = 0;
    let moonLandingTouchdownSpawned = false;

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
    const drawRocket = (
      x: number,
      y: number,
      angleRad: number,
      now: number,
      activeFlame: boolean,
      scaleFactor = 1,
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angleRad);
      if (scaleFactor !== 1) ctx.scale(scaleFactor, scaleFactor);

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

      const moonX = width - Math.max(58, width * 0.12);
      const moonY = Math.max(54, height * 0.17);

      if (prevStatus !== p.status) {
        if (p.status === "crashed") {
          moonLandingStartAt = now;
          moonLandingFromX = lastDrawnX || width * 0.55;
          moonLandingFromY = lastDrawnY || height * 0.45;
          moonLandingTouchdownSpawned = false;
        } else if (p.status === "cashed" && !p.reducedMotion) {
          spawnBurst(lastDrawnX || width * 0.6, lastDrawnY || height * 0.4, "#34D399", 22);
        }
        prevStatus = p.status;
      }

      // Progresso de altitude: 0 na cidade -> 0.25 saindo dos prédios -> 0.5 planeta Terra -> 1 espaço profundo
      const altitude =
        p.status === "countdown" || p.status === "idle"
          ? 0
          : Math.min(1, Math.log(Math.max(1, displayX100 / 100)) / Math.log(6.0));
      const isCrashedScene = p.status === "crashed";
      const landingElapsed = isCrashedScene && moonLandingStartAt > 0 ? Math.max(0, now - moonLandingStartAt) : 0;
      const landingFlightT = isCrashedScene
        ? p.reducedMotion
          ? 1
          : Math.min(1, landingElapsed / 680)
        : 0;
      const landingEase = 1 - Math.pow(1 - landingFlightT, 3);

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Céu dinâmico: atmosfera urbana -> estratosfera -> espaço profundo
      const skyTop = "#05070C";
      const skyMid = altitude > 0.42 || isCrashedScene ? "#080C14" : "#0D1A26";
      const skyBot = altitude > 0.6 || isCrashedScene ? "#0A101A" : "#122B2B";
      const bg = ctx.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, skyTop);
      bg.addColorStop(0.58, skyMid);
      bg.addColorStop(1, skyBot);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Estrelas surgindo progressivamente conforme o foguete deixa a cidade e a atmosfera
      const starVisibility = isCrashedScene
        ? 0.96
        : Math.min(1, 0.08 + Math.max(0, altitude - 0.05) * 1.05);
      const starShiftX = p.reducedMotion || p.status !== "flying" ? 0 : elapsedMs * 0.014;
      const starShiftY = p.reducedMotion || p.status !== "flying" ? 0 : elapsedMs * 0.022;
      for (const [sx, sy, sr, speed, phase] of STARS) {
        const x = ((sx * width - starShiftX * speed) % width + width) % width;
        const y = ((sy * height + starShiftY * speed) % height + height) % height;
        const twinkle = p.reducedMotion ? 0.85 : 0.62 + 0.38 * Math.sin(now * 0.0028 + phase);
        const alpha = starVisibility * twinkle * (sr > 1.25 ? 0.94 : 0.64);
        if (alpha <= 0.03) continue;
        ctx.fillStyle = sr > 1.35 ? `rgba(253, 230, 138, ${alpha.toFixed(3)})` : `rgba(226, 232, 240, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, sr, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Planeta Terra curvo: aparece logo depois de deixar os prédios e depois fica para trás
      const earthEnter = Math.min(1, Math.max(0, (altitude - 0.1) / 0.18));
      const earthExit = Math.max(0, 1 - Math.max(0, altitude - 0.36) / 0.44);
      const earthAlpha = isCrashedScene ? 0 : earthEnter * earthExit;
      if (earthAlpha > 0.02) {
        const earthR = Math.max(width * 1.08, 480);
        const earthCx = width * 0.5;
        const earthDrop = Math.max(0, altitude - 0.28) * height * 0.62;
        const earthCy = height + earthR - height * 0.16 + earthDrop;
        ctx.save();
        ctx.globalAlpha = earthAlpha;

        // Halo atmosférico esmeralda-azul da Terra
        const atmoGrad = ctx.createRadialGradient(
          earthCx,
          earthCy,
          earthR - 6,
          earthCx,
          earthCy,
          earthR + 46,
        );
        atmoGrad.addColorStop(0, "rgba(52, 211, 153, 0.46)");
        atmoGrad.addColorStop(0.45, "rgba(56, 189, 248, 0.18)");
        atmoGrad.addColorStop(1, "rgba(16, 185, 129, 0)");
        ctx.fillStyle = atmoGrad;
        ctx.beginPath();
        ctx.arc(earthCx, earthCy, earthR + 46, Math.PI * 1.15, Math.PI * 1.85);
        ctx.fill();

        // Superfície curva do Planeta Terra
        const earthGrad = ctx.createRadialGradient(
          earthCx,
          earthCy - earthR * 0.88,
          14,
          earthCx,
          earthCy,
          earthR,
        );
        earthGrad.addColorStop(0, "#155E75");
        earthGrad.addColorStop(0.32, "#115E59");
        earthGrad.addColorStop(0.68, "#0F2937");
        earthGrad.addColorStop(1, "#07131A");
        ctx.fillStyle = earthGrad;
        ctx.beginPath();
        ctx.arc(earthCx, earthCy, earthR, 0, Math.PI * 2);
        ctx.fill();

        // Linha brilhante do horizonte terrestre
        ctx.strokeStyle = "rgba(110, 231, 183, 0.65)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(earthCx, earthCy, earthR, Math.PI * 1.2, Math.PI * 1.8);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Skyline de prédios na Terra (visível no countdown e início da decolagem, desce e some ao subir)
      const cityAlpha = isCrashedScene ? 0 : Math.max(0, 1 - altitude / 0.28);
      if (cityAlpha > 0.02) {
        const cityOffsetY = altitude * height * 1.35;
        ctx.save();
        ctx.globalAlpha = cityAlpha;

        // Brilho urbano dourado/esmeralda no horizonte
        const cityGlow = ctx.createLinearGradient(0, height - 115 + cityOffsetY, 0, height + cityOffsetY);
        cityGlow.addColorStop(0, "rgba(228, 183, 121, 0)");
        cityGlow.addColorStop(0.65, "rgba(16, 185, 129, 0.14)");
        cityGlow.addColorStop(1, "rgba(228, 183, 121, 0.22)");
        ctx.fillStyle = cityGlow;
        ctx.fillRect(0, height - 115 + cityOffsetY, width, 125);

        for (const [bxNorm, bwNorm, bh, cols] of CITY_BUILDINGS) {
          const bx = bxNorm * width;
          const bw = Math.max(18, bwNorm * width);
          const by = height - bh + cityOffsetY;

          // Corpo do prédio em grafite escuro com contorno sutil
          ctx.fillStyle = "#0F151D";
          ctx.strokeStyle = "rgba(228, 183, 121, 0.18)";
          ctx.lineWidth = 1;
          ctx.fillRect(bx, by, bw, bh + 16);
          ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh + 15);

          // Janelinhas acesas (dourado e esmeralda suave)
          const padX = Math.max(4, bw * 0.18);
          const winW = Math.max(2.5, (bw - padX * 2 - (cols - 1) * 4) / cols);
          const rows = Math.max(2, Math.floor((bh - 14) / 11));
          for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
              // Padrão determinístico para algumas janelas ficarem apagadas
              if (((r * 7 + c * 13 + Math.round(bxNorm * 100)) % 5) === 0) continue;
              const wx = bx + padX + c * (winW + 4);
              const wy = by + 7 + r * 10;
              ctx.fillStyle =
                (r + c) % 4 === 0
                  ? "rgba(52, 211, 153, 0.45)"
                  : "rgba(253, 230, 138, 0.52)";
              ctx.fillRect(wx, wy, winW, 4);
            }
          }
        }

        // Base de lançamento no canto inferior esquerdo
        ctx.fillStyle = "#1E2530";
        ctx.fillRect(box.left + 16, height - 18 + cityOffsetY, 56, 18);
        ctx.fillStyle = "#E4B779";
        ctx.fillRect(box.left + 20, height - 20 + cityOffsetY, 48, 2.5);
        ctx.restore();
      }

      // 4. Lua no quadrante superior direito (destino do foguete; aurora dourada no pouso)
      const moonBaseR = Math.max(24, Math.min(width, height) * 0.074);
      const moonR = moonBaseR * (0.86 + altitude * 0.34 + (isCrashedScene ? 0.16 * landingEase : 0));
      ctx.save();
      const moonHalo = ctx.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, moonR * 3.3);
      if (isCrashedScene) {
        moonHalo.addColorStop(0, "rgba(253, 230, 138, 0.62)");
        moonHalo.addColorStop(0.42, "rgba(52, 211, 153, 0.24)");
        moonHalo.addColorStop(1, "rgba(52, 211, 153, 0)");
      } else {
        moonHalo.addColorStop(0, `rgba(253, 230, 138, ${(0.22 + altitude * 0.26).toFixed(3)})`);
        moonHalo.addColorStop(0.5, `rgba(228, 183, 121, ${(0.08 + altitude * 0.1).toFixed(3)})`);
        moonHalo.addColorStop(1, "rgba(228, 183, 121, 0)");
      }
      ctx.fillStyle = moonHalo;
      ctx.beginPath();
      ctx.arc(moonX, moonY, moonR * 3.3, 0, Math.PI * 2);
      ctx.fill();

      // Disco lunar com sombreamento 3D prata-champanhe
      const moonGrad = ctx.createRadialGradient(
        moonX - moonR * 0.32,
        moonY - moonR * 0.32,
        moonR * 0.1,
        moonX,
        moonY,
        moonR,
      );
      moonGrad.addColorStop(0, "#FFFDF5");
      moonGrad.addColorStop(0.52, "#E5DEC9");
      moonGrad.addColorStop(0.84, "#9CA3AF");
      moonGrad.addColorStop(1, "#525866");
      ctx.fillStyle = moonGrad;
      ctx.beginPath();
      ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
      ctx.fill();

      // Crateras sutis da Lua
      ctx.fillStyle = "rgba(55, 65, 81, 0.26)";
      for (const [cxOff, cyOff, crScale] of MOON_CRATERS) {
        ctx.beginPath();
        ctx.arc(moonX + cxOff * moonR, moonY + cyOff * moonR, crScale * moonR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = isCrashedScene ? "rgba(253, 230, 138, 0.9)" : "rgba(253, 230, 138, 0.35)";
      ctx.lineWidth = isCrashedScene ? 1.8 : 1;
      ctx.beginPath();
      ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
      ctx.stroke();

      // Aurora orbital animada quando o foguete pousa na Lua
      if (isCrashedScene && landingFlightT >= 0.88) {
        const pulseT = ((landingElapsed - 580) % 900) / 900;
        ctx.strokeStyle = `rgba(253, 230, 138, ${(0.75 * (1 - pulseT)).toFixed(3)})`;
        ctx.lineWidth = 2.2 * (1 - pulseT * 0.5);
        ctx.beginPath();
        ctx.arc(moonX, moonY, moonR + 4 + pulseT * moonR * 1.35, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Malha de radar concêntrica sutil (esmeralda/dourado)
      const radarX = (box.left + box.right) * 0.52;
      const radarY = (box.top + box.bottom) * 0.52;
      const maxRadarR = Math.min(width, height) * 0.46;
      ctx.strokeStyle = "rgba(52, 211, 153, 0.06)";
      ctx.lineWidth = 1;
      for (let i = 1; i <= 4; i += 1) {
        ctx.beginPath();
        ctx.arc(radarX, radarY, (maxRadarR * i) / 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(228, 183, 121, 0.04)";
      for (let a = 0; a < 8; a += 1) {
        const ang = (Math.PI * a) / 4;
        ctx.beginPath();
        ctx.moveTo(radarX, radarY);
        ctx.lineTo(radarX + Math.cos(ang) * maxRadarR, radarY + Math.sin(ang) * maxRadarR);
        ctx.stroke();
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
        } else {
          // Animação elegante de chegada e pouso na Lua (sem explosão seca)
          const targetX = moonX - moonR * 0.1;
          const targetY = moonY - moonR - 9;
          const startX = moonLandingFromX || tip.x;
          const startY = moonLandingFromY || tip.y;

          // Rastro estelar dourado conectando a curva até a trajetória final rumo à Lua
          const rx = startX + (targetX - startX) * landingEase;
          const ry =
            startY +
            (targetY - startY) * landingEase -
            Math.sin(landingEase * Math.PI) * 34;

          ctx.save();
          const lunarTrail = ctx.createLinearGradient(startX, startY, rx, ry);
          lunarTrail.addColorStop(0, "rgba(52, 211, 153, 0.28)");
          lunarTrail.addColorStop(0.55, "rgba(253, 230, 138, 0.72)");
          lunarTrail.addColorStop(1, "rgba(255, 253, 245, 0.95)");
          ctx.strokeStyle = lunarTrail;
          ctx.lineWidth = 2.4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          ctx.quadraticCurveTo(
            (startX + targetX) * 0.5,
            Math.min(startY, targetY) - 38,
            rx,
            ry,
          );
          ctx.stroke();
          ctx.restore();

          // Partículas douradas durante o voo final até a Lua
          if (landingFlightT < 0.95 && !p.reducedMotion && particles.length < 110) {
            particles.push({
              x: rx,
              y: ry,
              vx: (Math.random() - 0.5) * 1.4,
              vy: 0.6 + Math.random() * 1.2,
              life: 0,
              maxLife: 20 + Math.random() * 14,
              r: 1.4 + Math.random() * 2.0,
              color: Math.random() < 0.5 ? "#FDE68A" : "#34D399",
            });
          }

          // Ao tocar a Lua, dispara brilho festivo de pouso + finca bandeirinha dourada
          if (landingFlightT >= 0.96 && !moonLandingTouchdownSpawned && !p.reducedMotion) {
            moonLandingTouchdownSpawned = true;
            spawnBurst(targetX, moonY - moonR, "#FDE68A", 24);
          }

          const flightAngle = Math.atan2(targetY - startY, Math.max(1, targetX - startX));
          // Vai alinhando para ficar em pé (-PI/2) ao pousar no topo da Lua
          const landedAngle = flightAngle + (-Math.PI / 2 - flightAngle) * Math.pow(landingEase, 2);
          const rocketScale = 1 - 0.42 * landingEase;
          drawRocket(rx, ry, landedAngle, now, landingFlightT < 0.92, rocketScale);

          // Bandeira NobreBet dourada surgindo ao lado do foguete pousado na Lua
          if (landingFlightT >= 0.9) {
            const flagAlpha = Math.min(1, (landingFlightT - 0.9) / 0.1);
            const fx = targetX + 14;
            const fy = moonY - moonR + 2;
            ctx.save();
            ctx.globalAlpha = flagAlpha;
            ctx.strokeStyle = "#FDE68A";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(fx, fy);
            ctx.lineTo(fx, fy - 16);
            ctx.stroke();
            ctx.fillStyle = "#10B981";
            ctx.beginPath();
            ctx.moveTo(fx, fy - 16);
            ctx.lineTo(fx + 11, fy - 12.5);
            ctx.lineTo(fx, fy - 9);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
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
