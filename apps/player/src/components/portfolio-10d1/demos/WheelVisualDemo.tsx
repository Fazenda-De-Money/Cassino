"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PortfolioGameShell } from "@/components/portfolio-10d1/PortfolioGameShell";
import { easeOutCubic } from "@/lib/motion/motion-tokens";
import { WHEEL_SCENARIOS, WHEEL_SEGMENTS } from "@/lib/portfolio-10d1/demo-scenarios";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";

const STEP_DEG = 360 / WHEEL_SEGMENTS.length;

function sectorPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const rad1 = ((startDeg - 90) * Math.PI) / 180;
  const rad2 = ((endDeg - 90) * Math.PI) / 180;
  const x1 = (cx + r * Math.cos(rad1)).toFixed(2);
  const y1 = (cy + r * Math.sin(rad1)).toFixed(2);
  const x2 = (cx + r * Math.cos(rad2)).toFixed(2);
  const y2 = (cy + r * Math.sin(rad2)).toFixed(2);
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`;
}

export function WheelVisualDemo() {
  const prefs = useDemoPreferences();
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [status, setStatus] = useState<"idle" | "spinning" | "completed">("idle");
  const [rotationDeg, setRotationDeg] = useState(0);
  const rafRef = useRef<number | null>(null);
  const rotRef = useRef(0);

  const scenario = WHEEL_SCENARIOS[scenarioIdx] ?? WHEEL_SCENARIOS[0]!;

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const startSpin = () => {
    if (status === "spinning") return;
    prefs.playCue("start");
    const targetOffset = (360 - (scenario.targetIndex * STEP_DEG + STEP_DEG / 2)) % 360;
    const baseTurns = Math.ceil(rotRef.current / 360) * 360 + 1440;
    const targetAngle = baseTurns + targetOffset;

    if (prefs.reducedMotion) {
      rotRef.current = targetAngle;
      setRotationDeg(targetAngle);
      setStatus("completed");
      prefs.playCue("reveal");
      return;
    }

    const startAngle = rotRef.current;
    const startTs = performance.now();
    const duration = 2200;
    setStatus("spinning");

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTs) / duration);
      const next = startAngle + (targetAngle - startAngle) * easeOutCubic(t);
      rotRef.current = next;
      setRotationDeg(next);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        setStatus("completed");
        prefs.playCue("reveal");
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleCycleScenario = () => {
    if (status === "spinning") return;
    setScenarioIdx((prev) => (prev + 1) % WHEEL_SCENARIOS.length);
    setStatus("idle");
  };

  const outcomeText =
    status === "spinning"
      ? "Roda em movimento..."
      : status === "completed"
        ? scenario.description
        : `Pronto · ${scenario.label}`;

  const wheelStage = (
    <div data-testid="wheel-visual-stage" className="relative mx-auto flex w-full max-w-[300px] flex-col items-center py-2">
      <div
        aria-hidden="true"
        className="z-10 -mb-2 h-0 w-0 border-x-[10px] border-t-[16px] border-x-transparent border-t-[#e5b54d] drop-shadow"
      />
      <svg
        viewBox="0 0 320 320"
        aria-label="Roda Esmeralda de 12 setores"
        className="h-[268px] w-[268px] select-none sm:h-[296px] sm:w-[296px]"
      >
        <defs>
          <linearGradient id="czWheelRim" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f7e2a8" />
            <stop offset="50%" stopColor="#e5b54d" />
            <stop offset="100%" stopColor="#8a6112" />
          </linearGradient>
        </defs>
        <circle cx="160" cy="160" r="154" fill="#131720" stroke="url(#czWheelRim)" strokeWidth="8" />
        <g style={{ transform: `rotate(${rotationDeg.toFixed(2)}deg)`, transformOrigin: "160px 160px" }}>
          {WHEEL_SEGMENTS.map((seg) => {
            const a0 = seg.index * STEP_DEG;
            const a1 = a0 + STEP_DEG;
            const midRad = (((a0 + STEP_DEG / 2) - 90) * Math.PI) / 180;
            const tx = (160 + 104 * Math.cos(midRad)).toFixed(2);
            const ty = (160 + 104 * Math.sin(midRad)).toFixed(2);
            const fill =
              seg.tier === "gold" ? "#8b6318" : seg.tier === "emerald" ? "#0f6e3f" : "#1b212d";
            return (
              <g key={seg.index}>
                <path d={sectorPath(160, 160, 144, a0, a1)} fill={fill} stroke="#e5b54d" strokeWidth="1.2" />
                <text
                  x={tx}
                  y={ty}
                  fill="#f8fafc"
                  fontSize="13"
                  fontWeight="800"
                  textAnchor="middle"
                  dominantBaseline="central"
                  transform={`rotate(${(a0 + STEP_DEG / 2).toFixed(1)} ${tx} ${ty})`}
                >
                  {seg.label}
                </text>
              </g>
            );
          })}
          <circle cx="160" cy="160" r="34" fill="#0d1b15" stroke="#e5b54d" strokeWidth="4" />
          <polygon points="160,140 176,160 160,180 144,160" fill="#16b364" />
        </g>
      </svg>
    </div>
  );

  const fallbackView = (
    <div data-testid="wheel-fallback" className="space-y-2 p-2 text-sm">
      <p className="font-bold">Modo Acessível · Roda de 12 Setores</p>
      <p className="text-xs text-[var(--muted-foreground)]">
        Cenário selecionado: {scenario.label} ({scenario.description}).
      </p>
      <div className="grid grid-cols-4 gap-1.5 text-center text-xs font-bold">
        {WHEEL_SEGMENTS.map((s) => (
          <div
            key={s.index}
            className={`rounded-lg border px-2 py-2 ${
              status === "completed" && s.index === scenario.targetIndex
                ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                : "border-[var(--border)] bg-[var(--surface)]"
            }`}
          >
            #{s.index + 1} · {s.label}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <PortfolioGameShell
      title="Roda Esmeralda"
      kindLabel="Demonstração Visual Isolada"
      rules={[
        "Disco com 12 setores ilustrativos em ouro, esmeralda e grafite.",
        "Gira até o setor definido pelo cenário sintético escolhido.",
        "Demonstração puramente visual sem apostas ou RNG real.",
      ]}
      soundEnabled={prefs.soundEnabled}
      onToggleSound={prefs.toggleSound}
      reducedMotion={prefs.reducedMotion}
      onToggleReducedMotion={prefs.toggleReducedMotion}
      fallbackActive={prefs.fallbackActive}
      onToggleFallback={prefs.toggleFallback}
      outcomeText={outcomeText}
      outcomeTone={status === "spinning" ? "active" : status === "completed" ? "win" : "idle"}
      stageSlot={wheelStage}
      fallbackSlot={fallbackView}
      controlsSlot={
        <>
          <button
            type="button"
            data-testid="portfolio-primary-cta"
            disabled={status === "spinning"}
            onClick={startSpin}
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-base font-extrabold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] disabled:opacity-60"
          >
            {status === "spinning" ? "Girando..." : status === "completed" ? "Girar Novamente" : "Girar Roda"}
          </button>
          <button
            type="button"
            data-testid="portfolio-scenario-btn"
            disabled={status === "spinning"}
            onClick={handleCycleScenario}
            className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)] disabled:opacity-50"
          >
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Cenário {scenarioIdx + 1}/{WHEEL_SCENARIOS.length}</span>
          </button>
        </>
      }
    />
  );
}
