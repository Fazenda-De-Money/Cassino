"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { PortfolioGameShell } from "@/components/portfolio-10d1/PortfolioGameShell";
import { CRASH_SCENARIOS } from "@/lib/portfolio-10d1/demo-scenarios";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";

const STEPS = 36;
const X0 = 28;
const Y0 = 186;
const W = 304;
const H = 148;

function sampleCurve(stopFactor: number, progress: number) {
  const maxFactor = Math.max(stopFactor, 2.5);
  const currentFactor = 1 + (stopFactor - 1) * progress;
  const maxYNorm = Math.min(1, (stopFactor - 1) / (maxFactor - 1));
  const points: Array<{ x: number; y: number }> = [];
  const count = Math.max(2, Math.round(STEPS * progress));

  for (let i = 0; i <= count; i++) {
    const t = i / STEPS;
    if (t > progress && i === count) {
      const px = X0 + W * progress * 0.9;
      const py = Y0 - H * (maxYNorm * Math.pow(progress, 1.55));
      points.push({ x: Number(px.toFixed(1)), y: Number(py.toFixed(1)) });
      break;
    }
    const localProgress = Math.min(progress, t);
    const px = X0 + W * localProgress * 0.9;
    const py = Y0 - H * (maxYNorm * Math.pow(localProgress, 1.55));
    points.push({ x: Number(px.toFixed(1)), y: Number(py.toFixed(1)) });
  }

  const last = points[points.length - 1] ?? { x: X0, y: Y0 };
  const linePath = points.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const areaPath = `${linePath} L ${last.x} ${Y0} L ${X0} ${Y0} Z`;
  return { currentFactor, last, linePath, areaPath };
}

export function CrashVisualDemo() {
  const prefs = useDemoPreferences();
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [status, setStatus] = useState<"idle" | "running" | "stopped">("idle");
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);

  const scenario = CRASH_SCENARIOS[scenarioIdx] ?? CRASH_SCENARIOS[0]!;

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const startTrajectory = () => {
    if (status === "running") return;
    prefs.playCue("start");

    if (prefs.reducedMotion) {
      setProgress(1);
      setStatus("stopped");
      prefs.playCue("reveal");
      return;
    }

    setProgress(0);
    setStatus("running");
    const startTs = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTs) / scenario.durationMs);
      setProgress(t);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        setStatus("stopped");
        prefs.playCue("reveal");
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleCycleScenario = () => {
    if (status === "running") return;
    setScenarioIdx((prev) => (prev + 1) % CRASH_SCENARIOS.length);
    setStatus("idle");
    setProgress(0);
  };

  const curve = useMemo(() => sampleCurve(scenario.stopFactor, progress), [scenario.stopFactor, progress]);
  const displayFactor = curve.currentFactor.toFixed(2);

  const outcomeText =
    status === "running"
      ? `Trajetória em ascensão · ${displayFactor}×`
      : status === "stopped"
        ? `Parada fixa atingida em ${scenario.stopFactor.toFixed(2)}×`
        : `Pronto · ${scenario.label} (trajetória visual fixa)`;

  const crashStage = (
    <div data-testid="crash-visual-stage" className="relative mx-auto w-full max-w-[440px] py-1">
      <svg viewBox="0 0 360 220" aria-label="Curva visual de trajetória Crash" className="w-full select-none">
        <defs>
          <linearGradient id="czCrashArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={status === "stopped" ? "#e5b54d" : "#16b364"} stopOpacity="0.34" />
            <stop offset="100%" stopColor="#0f171a" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <rect x="6" y="8" width="348" height="204" rx="14" fill="#0d131a" stroke="#24303c" strokeWidth="1.5" />
        {[66, 106, 146, 186].map((y) => (
          <line key={y} x1="28" y1={y} x2="332" y2={y} stroke="#1f2a35" strokeWidth="1" strokeDasharray="4 4" />
        ))}
        <line x1="28" y1="30" x2="28" y2="186" stroke="#2b3947" strokeWidth="1.5" />
        <line x1="28" y1="186" x2="332" y2="186" stroke="#2b3947" strokeWidth="1.5" />

        {progress > 0 && <path d={curve.areaPath} fill="url(#czCrashArea)" />}
        {progress > 0 && (
          <path
            d={curve.linePath}
            fill="none"
            stroke={status === "stopped" ? "#e5b54d" : "#16b364"}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        <circle
          cx={curve.last.x}
          cy={curve.last.y}
          r={status === "stopped" ? 6.5 : 5}
          fill={status === "stopped" ? "#e5b54d" : "#34d399"}
          stroke="#0d131a"
          strokeWidth="2"
        />

        <text
          x="180"
          y="78"
          textAnchor="middle"
          fill={status === "stopped" ? "#e5b54d" : "#f8fafc"}
          fontSize="34"
          fontWeight="800"
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {displayFactor}×
        </text>
        <text x="180" y="102" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700">
          {status === "stopped" ? `Parada fixa em ${scenario.stopFactor.toFixed(2)}×` : "Trajetória visual demonstrativa"}
        </text>
      </svg>
    </div>
  );

  const fallbackView = (
    <div data-testid="crash-fallback" className="space-y-2 p-2 text-sm">
      <p className="font-bold">Modo Acessível · Trajetória Fixa</p>
      <p className="text-xs text-[var(--muted-foreground)]">
        Ponto atual: {displayFactor}× · Parada programada do cenário: {scenario.stopFactor.toFixed(2)}×.
      </p>
      <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--surface)]">
        <div
          className="h-full bg-[var(--primary)]"
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </div>
    </div>
  );

  return (
    <PortfolioGameShell
      title="Trajetória Crash"
      kindLabel="Demonstração Visual Isolada"
      rules={[
        "Exibe exclusivamente a curva ascendente até um ponto de parada fixo.",
        "Não há decisões financeiras, botão de saque ou contagem sob pressão.",
        "Cenários sintéticos locais sem ligação com RNG ou apostas.",
      ]}
      soundEnabled={prefs.soundEnabled}
      onToggleSound={prefs.toggleSound}
      reducedMotion={prefs.reducedMotion}
      onToggleReducedMotion={prefs.toggleReducedMotion}
      fallbackActive={prefs.fallbackActive}
      onToggleFallback={prefs.toggleFallback}
      outcomeText={outcomeText}
      outcomeTone={status === "running" ? "active" : status === "stopped" ? "win" : "idle"}
      stageSlot={crashStage}
      fallbackSlot={fallbackView}
      controlsSlot={
        <>
          <button
            type="button"
            data-testid="portfolio-primary-cta"
            disabled={status === "running"}
            onClick={startTrajectory}
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-base font-extrabold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] disabled:opacity-60"
          >
            {status === "running" ? "Em trajetória..." : status === "stopped" ? "Repetir Trajetória" : "Iniciar Trajetória"}
          </button>
          <button
            type="button"
            data-testid="portfolio-scenario-btn"
            disabled={status === "running"}
            onClick={handleCycleScenario}
            className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)] disabled:opacity-50"
          >
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{scenario.label}</span>
          </button>
        </>
      }
    />
  );
}
