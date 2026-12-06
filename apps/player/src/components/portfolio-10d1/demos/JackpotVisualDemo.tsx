"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PortfolioGameShell } from "@/components/portfolio-10d1/PortfolioGameShell";
import { easeOutCubic } from "@/lib/motion/motion-tokens";
import { JACKPOT_GROUPS, JACKPOT_SCENARIOS } from "@/lib/portfolio-10d1/demo-scenarios";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";

const JACKPOT_SLICES = JACKPOT_GROUPS.reduce<
  Array<(typeof JACKPOT_GROUPS)[number] & { startDeg: number; endDeg: number; midDeg: number }>
>((acc, g) => {
  const startDeg = acc.length > 0 ? acc[acc.length - 1]!.endDeg : 0;
  const sweep = (g.sharePct / 100) * 360;
  return [...acc, { ...g, startDeg, endDeg: startDeg + sweep, midDeg: startDeg + sweep / 2 }];
}, []);

function arcRingPath(cx: number, cy: number, rOuter: number, rInner: number, a0: number, a1: number): string {
  const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const x1 = (cx + rOuter * Math.cos(rad(a0))).toFixed(2);
  const y1 = (cy + rOuter * Math.sin(rad(a0))).toFixed(2);
  const x2 = (cx + rOuter * Math.cos(rad(a1))).toFixed(2);
  const y2 = (cy + rOuter * Math.sin(rad(a1))).toFixed(2);
  const x3 = (cx + rInner * Math.cos(rad(a1))).toFixed(2);
  const y3 = (cy + rInner * Math.sin(rad(a1))).toFixed(2);
  const x4 = (cx + rInner * Math.cos(rad(a0))).toFixed(2);
  const y4 = (cy + rInner * Math.sin(rad(a0))).toFixed(2);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 ${large} 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 ${large} 0 ${x4} ${y4} Z`;
}

export function JackpotVisualDemo() {
  const prefs = useDemoPreferences();
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [status, setStatus] = useState<"idle" | "spinning" | "completed">("idle");
  const [rotationDeg, setRotationDeg] = useState(0);
  const rafRef = useRef<number | null>(null);
  const rotRef = useRef(0);

  const slices = JACKPOT_SLICES;

  const scenario = JACKPOT_SCENARIOS[scenarioIdx] ?? JACKPOT_SCENARIOS[0]!;
  const targetSlice = slices.find((s) => s.id === scenario.targetGroupId) ?? slices[0]!;

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const startSelection = () => {
    if (status === "spinning") return;
    prefs.playCue("start");
    const targetOffset = (360 - targetSlice.midDeg) % 360;
    const baseTurns = Math.ceil(rotRef.current / 360) * 360 + 1080;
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
    const duration = 2100;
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
    setScenarioIdx((prev) => (prev + 1) % JACKPOT_SCENARIOS.length);
    setStatus("idle");
  };

  const outcomeText =
    status === "spinning"
      ? "Selecionando grupo no anel..."
      : status === "completed"
        ? `Selecionado: ${targetSlice.label} (${targetSlice.sharePct}% do anel)`
        : `Pronto · ${scenario.label}`;

  const ringStage = (
    <div data-testid="jackpot-visual-stage" className="mx-auto flex w-full max-w-[320px] flex-col items-center gap-2 py-1">
      <div
        aria-hidden="true"
        className="z-10 -mb-3 h-0 w-0 border-x-[9px] border-t-[14px] border-x-transparent border-t-[#e5b54d]"
      />
      <svg viewBox="0 0 300 300" aria-label="Anel circular de seleção visual" className="h-[246px] w-[246px] select-none sm:h-[268px] sm:w-[268px]">
        <circle cx="150" cy="150" r="140" fill="#0d131a" stroke="#2a3442" strokeWidth="4" />
        <g style={{ transform: `rotate(${rotationDeg.toFixed(2)}deg)`, transformOrigin: "150px 150px" }}>
          {slices.map((s) => (
            <path
              key={s.id}
              d={arcRingPath(150, 150, 132, 76, s.startDeg, s.endDeg)}
              fill={s.color}
              stroke="#0d131a"
              strokeWidth="2.5"
            />
          ))}
        </g>
        <circle cx="150" cy="150" r="68" fill="#131922" stroke="#e5b54d" strokeWidth="2.5" />
        <text x="150" y="144" textAnchor="middle" fill="#e5b54d" fontSize="11" fontWeight="800">
          {status === "completed" ? targetSlice.label.toUpperCase() : "SELEÇÃO VISUAL"}
        </text>
        <text x="150" y="164" textAnchor="middle" fill="#cbd5e1" fontSize="12" fontWeight="700">
          {status === "completed" ? `Arco ${targetSlice.sharePct}%` : "5 Grupos Simbólicos"}
        </text>
      </svg>

      <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-bold">
        {slices.map((s) => (
          <span
            key={s.id}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5"
          >
            <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
            <span>{s.label.replace("Grupo ", "")} {s.sharePct}%</span>
          </span>
        ))}
      </div>
    </div>
  );

  const fallbackView = (
    <div data-testid="jackpot-fallback" className="space-y-2 p-2 text-sm">
      <p className="font-bold">Modo Acessível · Seleção Circular Simbólica</p>
      <ul className="space-y-1 text-xs">
        {slices.map((s) => (
          <li
            key={s.id}
            className={`flex justify-between rounded-lg border px-2.5 py-2 font-bold ${
              status === "completed" && s.id === targetSlice.id
                ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                : "border-[var(--border)] bg-[var(--surface)]"
            }`}
          >
            <span>{s.label}</span>
            <span>{s.sharePct}%</span>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <PortfolioGameShell
      title="Anel Jackpot"
      kindLabel="Demonstração Visual Isolada"
      rules={[
        "Anel circular com 5 grupos simbólicos proporcionais (sem valores monetários).",
        "Gira suavemente até destacar o grupo definido no cenário sintético.",
        "Não representa pote acumulado em dinheiro real nem créditos reais.",
      ]}
      soundEnabled={prefs.soundEnabled}
      onToggleSound={prefs.toggleSound}
      reducedMotion={prefs.reducedMotion}
      onToggleReducedMotion={prefs.toggleReducedMotion}
      fallbackActive={prefs.fallbackActive}
      onToggleFallback={prefs.toggleFallback}
      outcomeText={outcomeText}
      outcomeTone={status === "spinning" ? "active" : status === "completed" ? "win" : "idle"}
      stageSlot={ringStage}
      fallbackSlot={fallbackView}
      controlsSlot={
        <>
          <button
            type="button"
            data-testid="portfolio-primary-cta"
            disabled={status === "spinning"}
            onClick={startSelection}
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-base font-extrabold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] disabled:opacity-60"
          >
            {status === "spinning" ? "Selecionando..." : status === "completed" ? "Nova Seleção" : "Iniciar Seleção"}
          </button>
          <button
            type="button"
            data-testid="portfolio-scenario-btn"
            disabled={status === "spinning"}
            onClick={handleCycleScenario}
            className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)] disabled:opacity-50"
          >
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Cenário {scenarioIdx + 1}/{JACKPOT_SCENARIOS.length}</span>
          </button>
        </>
      }
    />
  );
}
