"use client";

import { useEffect, useRef, useState } from "react";
import { easeOutCubic } from "@/lib/motion/motion-tokens";

export type NumericEasingKind = "linear" | "easeOutCubic" | "easeOutExpo";

export function formatTabularFcred(minor: number): string {
  return (Math.max(0, minor) / 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function applyEasing(t: number, kind: NumericEasingKind): number {
  const c = Math.max(0, Math.min(1, t));
  if (kind === "linear") return c;
  if (kind === "easeOutExpo") return c >= 1 ? 1 : 1 - Math.pow(2, -10 * c);
  return easeOutCubic(c);
}

export interface AnimatedTabularNumberProps {
  readonly valueMinor: number;
  readonly easing?: NumericEasingKind;
  readonly durationMs?: number;
  readonly reducedMotion?: boolean;
  readonly staticMode?: boolean;
  readonly testId?: string;
  readonly className?: string;
  readonly unitLabel?: string;
}

export function AnimatedTabularNumber({
  valueMinor,
  easing = "easeOutCubic",
  durationMs = 650,
  reducedMotion = false,
  staticMode = false,
  testId = "lab-numeric-value",
  className = "",
  unitLabel = "FCRED",
}: AnimatedTabularNumberProps) {
  const [displayMinor, setDisplayMinor] = useState(valueMinor);
  const currentRef = useRef(valueMinor);

  useEffect(() => {
    if (reducedMotion || staticMode || currentRef.current === valueMinor) {
      const raf = requestAnimationFrame(() => {
        currentRef.current = valueMinor;
        setDisplayMinor(valueMinor);
      });
      return () => cancelAnimationFrame(raf);
    }

    const from = currentRef.current;
    const to = valueMinor;
    const t0 = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - t0) / Math.max(80, durationMs));
      const val = Math.round(from + (to - from) * applyEasing(elapsed, easing));
      currentRef.current = val;
      setDisplayMinor(val);
      if (elapsed < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [valueMinor, easing, durationMs, reducedMotion, staticMode]);

  const effective = reducedMotion || staticMode ? valueMinor : displayMinor;

  return (
    <span
      data-testid={testId}
      aria-live="polite"
      className={`inline-flex min-w-[12ch] items-baseline justify-end gap-1.5 font-mono tabular-nums ${className}`}
    >
      <span>{formatTabularFcred(effective)}</span>
      <span className="text-[0.65em] font-bold tracking-wider text-[#e5b54d]">{unitLabel}</span>
    </span>
  );
}

const TEST_PRESETS_MINOR = [0, 2500, 45000, 500000, 1875050] as const;

export function NumericAnimationLab({
  reducedMotion,
}: {
  readonly reducedMotion: boolean;
}) {
  const [targetMinor, setTargetMinor] = useState<number>(45000);
  const [easing, setEasing] = useState<NumericEasingKind>("easeOutCubic");
  const [staticMode, setStaticMode] = useState(false);

  return (
    <section
      aria-labelledby="numeric-lab-title"
      data-testid="numeric-animation-lab"
      className="rounded-2xl border border-[#2d3b33] bg-[#101613] p-3.5 text-[#f8fafc]"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="numeric-lab-title" className="text-sm font-extrabold text-[#fef3c7]">
            Numeric Animation Lab (Fictício)
          </h3>
          <p className="text-xs text-[#94a3b8]">
            Dígitos tabulares estáveis · sem vínculo com ledger ou dinheiro real
          </p>
        </div>
        <div className="rounded-xl border border-[#b98c38]/60 bg-[#090d0b] px-3 py-1.5">
          <AnimatedTabularNumber
            valueMinor={targetMinor}
            easing={easing}
            reducedMotion={reducedMotion}
            staticMode={staticMode}
            testId="numeric-lab-display"
            className="text-lg font-extrabold text-[#fef3c7]"
          />
        </div>
      </div>

      <div className="mb-2.5 flex flex-wrap gap-1.5">
        {TEST_PRESETS_MINOR.map((preset) => (
          <button
            key={preset}
            type="button"
            data-testid={`numeric-preset-${preset}`}
            onClick={() => setTargetMinor(preset)}
            className={`min-h-9 rounded-lg border px-2.5 font-mono text-xs font-bold ${
              targetMinor === preset
                ? "border-[#34d399] bg-[#0e3624] text-[#d1fae5]"
                : "border-[#2a342e] bg-[#151c18] text-[#cbd5e1]"
            }`}
          >
            {formatTabularFcred(preset)}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          {(["linear", "easeOutCubic", "easeOutExpo"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => setEasing(kind)}
              className={`min-h-9 rounded-lg border px-2 font-bold ${
                easing === kind
                  ? "border-[#e5b54d] bg-[#2a2110] text-[#fef3c7]"
                  : "border-[#2a342e] bg-[#151c18] text-[#94a3b8]"
              }`}
            >
              {kind}
            </button>
          ))}
        </div>
        <button
          type="button"
          data-testid="numeric-static-toggle"
          aria-pressed={staticMode}
          onClick={() => setStaticMode((v) => !v)}
          className={`min-h-9 rounded-lg border px-2.5 font-bold ${
            staticMode
              ? "border-[#fde047] bg-[#29220e] text-[#fef08a]"
              : "border-[#2a342e] bg-[#151c18] text-[#cbd5e1]"
          }`}
        >
          {staticMode ? "Modo Estático: Ativo" : "Modo Estático: Desligado"}
        </button>
      </div>
    </section>
  );
}
