"use client";

import { memo } from "react";
import {
  AVIADOR_DEFAULT_GROWTH_PER_MS,
  buildCurveGeometry,
  chartPoint,
  chartScaleFor,
  formatMultiplierX100,
  yAxisTicksX100,
  type ChartBox,
} from "@/lib/aviador/flight-math";
import { cn } from "@/lib/cn";
import styles from "./AviadorEsmeralda.module.css";

export type SceneStatus = "idle" | "flying" | "cashed" | "crashed";

const VIEW_W = 360;
const VIEW_H = 390;
const BOX: ChartBox = { left: 52, right: 336, top: 96, bottom: 302 };

/** Estrelas em posições fixas (sem Math.random: a cena é determinística). */
const STARS: ReadonlyArray<readonly [number, number, number]> = [
  [18, 22, 1.1], [44, 58, 0.8], [71, 18, 1.3], [96, 44, 0.7], [128, 26, 1], [151, 62, 0.8], [176, 16, 1.2],
  [205, 40, 0.7], [232, 22, 1], [256, 70, 0.8], [338, 84, 1.1], [24, 96, 0.7], [118, 88, 0.9], [194, 92, 0.7],
  [318, 120, 0.8], [62, 132, 0.6], [270, 108, 0.7], [346, 20, 0.9], [8, 160, 0.7], [352, 176, 0.6],
];

const CLOUDS = [
  { y: 74, scale: 0.75, speed: 0.012, base: 30 },
  { y: 150, scale: 1.05, speed: 0.019, base: 210 },
  { y: 214, scale: 0.85, speed: 0.015, base: 90 },
  { y: 262, scale: 1.25, speed: 0.024, base: 290 },
] as const;

const STREAKS = [
  { y: 60, base: 260, len: 46 },
  { y: 118, base: 80, len: 30 },
  { y: 176, base: 330, len: 52 },
  { y: 236, base: 170, len: 36 },
] as const;

function wrap(value: number, min: number, max: number): number {
  const span = max - min;
  return ((((value - min) % span) + span) % span) + min;
}

const Backdrop = memo(function Backdrop({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <g>
      <rect width={VIEW_W} height={VIEW_H} fill="url(#avi-sky)" />
      <rect width={VIEW_W} height={VIEW_H} fill="url(#avi-aurora)" />
      {STARS.map(([x, y, r], i) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r={r}
          fill="#fff7d6"
          className={reducedMotion ? undefined : styles.twinkle}
          style={reducedMotion ? { opacity: 0.7 } : { animationDelay: `${(i % 7) * 0.45}s` }}
        />
      ))}
      <circle cx={304} cy={44} r={34} fill="url(#avi-moon-glow)" />
      <circle cx={304} cy={44} r={15} fill="url(#avi-moon)" />
      <circle cx={299} cy={40} r={2.6} fill="rgba(140,120,60,0.35)" />
      <circle cx={308} cy={49} r={1.8} fill="rgba(140,120,60,0.3)" />
    </g>
  );
});

const Foreground = memo(function Foreground() {
  return (
    <g>
      <path d="M0 390 L0 370 Q90 350 180 364 Q270 380 360 362 L360 390 Z" fill="#03130c" />
      <path
        d="M0 390 L0 350 L14 350 L14 332 L10 332 L19 312 L28 332 L24 332 L24 346 L40 346 L40 326 L36 326 L46 300 L56 326 L52 326 L52 344 L70 344 L70 334 L76 334 L76 340 L82 340 L82 334 L88 334 L88 344 L100 344 L100 320 L96 320 L105 298 L114 320 L110 320 L110 354 L132 356 L132 390 Z"
        fill="#041a10"
        stroke="rgba(229,181,77,0.35)"
        strokeWidth={1}
      />
      <path
        d="M228 390 L228 356 L246 354 L246 322 L242 322 L251 302 L260 322 L256 322 L256 342 L274 342 L274 330 L280 330 L280 336 L286 336 L286 330 L292 330 L292 342 L304 342 L304 318 L300 318 L310 292 L320 318 L316 318 L316 340 L334 340 L334 326 L330 326 L339 308 L348 326 L344 326 L344 350 L360 350 L360 390 Z"
        fill="#041a10"
        stroke="rgba(229,181,77,0.35)"
        strokeWidth={1}
      />
      {[
        [17, 338], [48, 312], [103, 308], [74, 348], [249, 310], [308, 302], [337, 318], [282, 346],
      ].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={3} height={5} rx={1} fill="#f6cf6a" opacity={0.85} />
      ))}
      <Crystals x={0} />
      <Crystals x={VIEW_W} mirror />
    </g>
  );
});

function Crystals({ x, mirror = false }: { x: number; mirror?: boolean }) {
  return (
    <g transform={mirror ? `translate(${x} 0) scale(-1 1)` : `translate(${x} 0)`}>
      <path d="M2 392 L12 346 L26 392 Z" fill="url(#avi-crystal)" stroke="rgba(190,255,220,0.5)" strokeWidth={0.8} />
      <path d="M18 392 L34 318 L50 392 Z" fill="url(#avi-crystal)" stroke="rgba(190,255,220,0.55)" strokeWidth={0.9} />
      <path d="M44 392 L55 352 L64 392 Z" fill="url(#avi-crystal)" stroke="rgba(190,255,220,0.45)" strokeWidth={0.8} />
      <path d="M34 318 L31 392 M12 346 L11 392" stroke="rgba(230,255,240,0.45)" strokeWidth={0.8} />
      <circle cx={34} cy={322} r={2.2} fill="#eafff4" opacity={0.85} />
    </g>
  );
}

function Cloud({ x, y, scale }: { x: number; y: number; scale: number }) {
  return <use href="#avi-cloud" transform={`translate(${x.toFixed(1)} ${y}) scale(${scale})`} />;
}

function Plane({ glow }: { glow: "none" | "gold" }) {
  return (
    <g filter={glow === "gold" ? "url(#avi-gold-glow)" : undefined}>
      <path d="M2 18 L14 19 L10 25 L1 24 Z" fill="url(#avi-plane-wing)" stroke="#f3cf73" strokeWidth={0.8} />
      <path d="M3 19 L0 6 L7 6 L15 16 Z" fill="url(#avi-plane-body)" stroke="#f3cf73" strokeWidth={0.9} />
      <path
        d="M3 20 C9 14 21 12.5 35 12.5 L57 12.5 C63 12.5 67 14.2 69 17.5 C67 21 63 23 57 23 L31 24 C18 24 8 23 3 20 Z"
        fill="url(#avi-plane-body)"
        stroke="#f3cf73"
        strokeWidth={1}
      />
      <path d="M8 19.6 C24 18.6 44 18.2 66 17.6" stroke="#f3cf73" strokeWidth={1.3} fill="none" />
      <path d="M38 12.8 C40 6.5 47.5 5.2 52 8.2 L55 12.8 Z" fill="url(#avi-plane-glass)" stroke="#f3cf73" strokeWidth={0.9} />
      <path d="M27 20 L47 19.5 L40 33 L24 33 Z" fill="url(#avi-plane-wing)" stroke="#f3cf73" strokeWidth={1} />
      <path d="M22 16.2 L23.2 13.6 L24.6 15.3 L26 13.2 L27.4 15.3 L28.8 13.6 L30 16.2 Z" fill="#f3cf73" />
      <path d="M64 13.6 C66.5 14.6 68 16 68.6 17.6 C68 19.3 66.5 20.6 64 21.5 Z" fill="url(#avi-gold)" />
      <path d="M68 14.4 C72.5 15.4 75 16.8 75.6 17.6 C75 18.5 72.5 19.9 68 20.8 Z" fill="url(#avi-gold)" stroke="#7a5218" strokeWidth={0.5} />
      <ellipse
        cx={70.5}
        cy={17.6}
        rx={2}
        ry={13}
        fill="rgba(251,231,161,0.16)"
        stroke="rgba(251,231,161,0.6)"
        strokeWidth={0.6}
        className={styles.prop}
      />
    </g>
  );
}

function Defs() {
  return (
    <defs>
      <linearGradient id="avi-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#031a10" />
        <stop offset="0.55" stopColor="#06281a" />
        <stop offset="1" stopColor="#0b3a25" />
      </linearGradient>
      <radialGradient id="avi-aurora" cx="0.3" cy="0.75" r="0.8">
        <stop offset="0" stopColor="rgba(22,179,100,0.32)" />
        <stop offset="1" stopColor="rgba(22,179,100,0)" />
      </radialGradient>
      <radialGradient id="avi-moon" cx="0.4" cy="0.35" r="0.7">
        <stop offset="0" stopColor="#fff9de" />
        <stop offset="0.7" stopColor="#efdc9a" />
        <stop offset="1" stopColor="#c9ab5b" />
      </radialGradient>
      <radialGradient id="avi-moon-glow">
        <stop offset="0" stopColor="rgba(251,231,161,0.35)" />
        <stop offset="1" stopColor="rgba(251,231,161,0)" />
      </radialGradient>
      <linearGradient id="avi-cloud-fill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#24563d" />
        <stop offset="1" stopColor="#0a2a1b" />
      </linearGradient>
      <linearGradient id="avi-cloud-rim" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#fbe7a1" />
        <stop offset="1" stopColor="#b98c38" />
      </linearGradient>
      <g id="avi-cloud">
        <g stroke="url(#avi-cloud-rim)" strokeWidth={3} fill="none" opacity={0.8}>
          <ellipse cx={30} cy={34} rx={26} ry={16} />
          <ellipse cx={58} cy={24} rx={26} ry={20} />
          <ellipse cx={86} cy={30} rx={24} ry={17} />
          <ellipse cx={104} cy={38} rx={18} ry={12} />
        </g>
        <g fill="url(#avi-cloud-fill)" opacity={0.96}>
          <ellipse cx={30} cy={34} rx={26} ry={16} />
          <ellipse cx={58} cy={24} rx={26} ry={20} />
          <ellipse cx={86} cy={30} rx={24} ry={17} />
          <ellipse cx={104} cy={38} rx={18} ry={12} />
          <ellipse cx={60} cy={40} rx={44} ry={10} />
        </g>
      </g>
      <linearGradient id="avi-crystal" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#7dffc0" />
        <stop offset="0.45" stopColor="#16b364" />
        <stop offset="1" stopColor="#04361f" />
      </linearGradient>
      <linearGradient id="avi-curve" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" stopColor="#0e8a4f" />
        <stop offset="0.6" stopColor="#2ee08a" />
        <stop offset="1" stopColor="#b9ffd9" />
      </linearGradient>
      <linearGradient id="avi-area" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="rgba(46,224,138,0.38)" />
        <stop offset="1" stopColor="rgba(46,224,138,0)" />
      </linearGradient>
      <linearGradient id="avi-streak" x1="1" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="rgba(251,231,161,0)" />
        <stop offset="0.5" stopColor="rgba(251,231,161,0.55)" />
        <stop offset="1" stopColor="rgba(61,242,154,0)" />
      </linearGradient>
      <linearGradient id="avi-plane-body" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#3be394" />
        <stop offset="0.45" stopColor="#12945a" />
        <stop offset="1" stopColor="#064d2c" />
      </linearGradient>
      <linearGradient id="avi-plane-wing" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#25c277" />
        <stop offset="1" stopColor="#095c35" />
      </linearGradient>
      <linearGradient id="avi-plane-glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#e6fff4" />
        <stop offset="0.5" stopColor="#7adbb6" />
        <stop offset="1" stopColor="#1d6b4d" />
      </linearGradient>
      <linearGradient id="avi-gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff0b5" />
        <stop offset="0.5" stopColor="#e5b54d" />
        <stop offset="1" stopColor="#8a5d1c" />
      </linearGradient>
      <filter id="avi-glow" x="-20%" y="-30%" width="140%" height="160%">
        <feGaussianBlur stdDeviation="3.2" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <filter id="avi-gold-glow" x="-40%" y="-60%" width="180%" height="220%">
        <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#f6d77f" floodOpacity="0.9" />
      </filter>
    </defs>
  );
}

export interface AviadorSceneProps {
  status: SceneStatus;
  /** Tempo de voo representado pela ponta da curva (ms no relógio do servidor). */
  curveEndMs: number;
  /** Multiplicador exibido na placa (centésimos). */
  displayX100: number;
  growthPerMs?: number;
  /** Relógio usado só para o paralaxe das nuvens. */
  parallaxMs: number;
  reducedMotion: boolean;
  plaqueLabel: string;
}

export function AviadorScene({
  status,
  curveEndMs,
  displayX100,
  growthPerMs = AVIADOR_DEFAULT_GROWTH_PER_MS,
  parallaxMs,
  reducedMotion,
  plaqueLabel,
}: AviadorSceneProps) {
  const flying = status !== "idle";
  const topX100 = Math.max(100, 100 * Math.exp(growthPerMs * Math.max(0, curveEndMs)));
  const scale = chartScaleFor(curveEndMs, topX100);
  const ticks = yAxisTicksX100(scale.yMaxX100);
  const curve = flying ? buildCurveGeometry(BOX, scale, curveEndMs, growthPerMs) : null;
  const tip = curve?.tip ?? chartPoint(BOX, scale, 0, 100);
  const angle = curve?.angleDeg ?? -8;
  const drift = reducedMotion ? 0 : parallaxMs;

  return (
    <div className={cn(styles.frame, reducedMotion && styles.reduced)}>
      <svg className={styles.gem} viewBox="0 0 46 40" aria-hidden="true">
        <defs>
          <linearGradient id="avi-gem-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#9dffcc" />
            <stop offset="0.5" stopColor="#16b364" />
            <stop offset="1" stopColor="#05391f" />
          </linearGradient>
        </defs>
        <path d="M12 2 H34 L44 13 L23 38 L2 13 Z" fill="url(#avi-gem-fill)" stroke="#f3cf73" strokeWidth={2} />
        <path
          d="M2 13 H44 M12 2 L17 13 L23 38 M34 2 L29 13 L23 38 M17 13 L23 2 L29 13"
          stroke="rgba(255,255,255,0.5)"
          strokeWidth={1}
          fill="none"
        />
      </svg>
      {(["cornerTL", "cornerTR", "cornerBL", "cornerBR"] as const).map((corner) => (
        <svg key={corner} className={cn(styles.corner, styles[corner])} viewBox="0 0 30 30" aria-hidden="true">
          <path d="M3 27 C3 12 12 3 27 3" stroke="#f6d77f" strokeWidth={3} fill="none" strokeLinecap="round" />
          <path d="M9 27 C9 17 17 9 27 9" stroke="#8a5d1c" strokeWidth={1.5} fill="none" strokeLinecap="round" />
          <circle cx={5} cy={5} r={3.4} fill="#16b364" stroke="#f6d77f" strokeWidth={1.4} />
        </svg>
      ))}

      <div className={styles.frameInner}>
        <svg className={styles.stageSvg} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} aria-hidden="true" focusable="false">
          <Defs />
          <Backdrop reducedMotion={reducedMotion} />

          {flying && status === "flying"
            ? STREAKS.map((s) => {
                const x = wrap(s.base - drift * 0.09, -60, VIEW_W + 60);
                return (
                  <line
                    key={s.y}
                    x1={x}
                    y1={s.y}
                    x2={x - s.len}
                    y2={s.y + s.len * 0.45}
                    stroke="url(#avi-streak)"
                    strokeWidth={1.4}
                    strokeLinecap="round"
                  />
                );
              })
            : null}

          {CLOUDS.map((c) => (
            <Cloud key={c.y} x={wrap(c.base - drift * c.speed, -150, VIEW_W + 20)} y={c.y} scale={c.scale} />
          ))}

          <Foreground />

          <g>
            {ticks.map((t) => {
              const y = chartPoint(BOX, scale, 0, t).y;
              return (
                <g key={t}>
                  <line
                    x1={BOX.left}
                    x2={BOX.right}
                    y1={y}
                    y2={y}
                    stroke="rgba(251,231,161,0.13)"
                    strokeDasharray="2 5"
                  />
                  <text
                    x={BOX.left - 6}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize={10}
                    fontWeight={700}
                    fill="rgba(251,231,161,0.85)"
                    style={{ fontVariantNumeric: "tabular-nums" }}
                  >
                    {formatMultiplierX100(t)}
                  </text>
                </g>
              );
            })}
            <line x1={BOX.left} x2={BOX.right} y1={BOX.bottom} y2={BOX.bottom} stroke="url(#avi-gold)" strokeWidth={1.4} />
            <line x1={BOX.left} x2={BOX.left} y1={BOX.top - 6} y2={BOX.bottom} stroke="rgba(229,181,77,0.55)" strokeWidth={1} />
          </g>

          {curve ? (
            <g opacity={status === "crashed" ? 0.55 : 1}>
              <path d={curve.areaPath} fill="url(#avi-area)" />
              <path
                d={curve.linePath}
                fill="none"
                stroke="url(#avi-curve)"
                strokeWidth={3.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                filter="url(#avi-glow)"
              />
              {curve.dots.map((d) => (
                <circle key={`${d.x.toFixed(0)}`} cx={d.x} cy={d.y} r={2.6} fill="#c8ffe2" stroke="#16b364" strokeWidth={1} />
              ))}
              <line
                x1={tip.x}
                x2={tip.x}
                y1={tip.y}
                y2={BOX.bottom}
                stroke="rgba(251,231,161,0.55)"
                strokeWidth={1}
                strokeDasharray="3 4"
              />
              <circle cx={tip.x} cy={tip.y} r={4.2} fill="#eafff4" stroke="#2ee08a" strokeWidth={2} filter="url(#avi-glow)" />
            </g>
          ) : null}

          <g transform={`translate(${tip.x.toFixed(1)} ${tip.y.toFixed(1)}) rotate(${angle.toFixed(1)})`}>
            <g
              key={status === "crashed" ? "crashed" : "plane"}
              className={status === "crashed" ? styles.planeFlyAway : status === "idle" ? styles.planeIdle : undefined}
            >
              <g transform="translate(-4 -24)">
                <Plane glow={status === "cashed" ? "gold" : "none"} />
              </g>
            </g>
          </g>
        </svg>

        <div
          className={cn(
            styles.plaque,
            status === "crashed" && styles.plaqueCrashed,
            status === "cashed" && styles.plaqueWon,
            status === "idle" && styles.plaqueIdle,
          )}
          aria-hidden="true"
        >
          <Wing id="avi-wing-l" />
          <div className={styles.plaqueBody}>
            <span className={styles.plaqueValue} data-testid="aviador-multiplier">
              {formatMultiplierX100(displayX100)}
            </span>
            <span className={styles.plaqueLabel}>{plaqueLabel}</span>
          </div>
          <Wing id="avi-wing-r" right />
        </div>
      </div>

      <div className={styles.titleRibbon} aria-hidden="true">
        Aviador Esmeralda
      </div>
    </div>
  );
}

function Wing({ id, right = false }: { id: string; right?: boolean }) {
  return (
    <svg className={cn(styles.wing, right && styles.wingRight)} viewBox="0 0 58 34" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff0b5" />
          <stop offset="0.55" stopColor="#e5b54d" />
          <stop offset="1" stopColor="#8a5d1c" />
        </linearGradient>
      </defs>
      <path
        d="M58 9 C44 4 26 2 2 6 C10 9 16 11 22 12 C14 13 8 15 4 18 C14 19 22 19 28 18 C22 21 17 24 14 28 C26 27 38 23 46 18 C51 15 55 12 58 9 Z"
        fill={`url(#${id})`}
        stroke="#7a5218"
        strokeWidth={1}
      />
      <path d="M50 11 C40 9 30 9 20 10 M48 15 C40 15 33 16 26 17" stroke="rgba(122,82,24,0.7)" strokeWidth={0.9} fill="none" />
    </svg>
  );
}
