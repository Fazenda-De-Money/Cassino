"use client";

import { useEffect, useRef, useState } from "react";
import { easeOutCubic } from "@/lib/motion/motion-tokens";

export interface AnimatedFcredCounterProps {
  label: string;
  valueMinor: number;
  reducedMotion: boolean;
  signed?: boolean;
  testId: string;
}

export function formatFcredMinor(minor: number, signed = false): string {
  const absFormatted = (Math.abs(minor) / 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const prefix = minor < 0 ? "-" : signed && minor > 0 ? "+" : "";
  return `${prefix}${absFormatted}`;
}

export function AnimatedFcredCounter({
  label,
  valueMinor,
  reducedMotion,
  signed = false,
  testId,
}: AnimatedFcredCounterProps) {
  const [renderedMinor, setRenderedMinor] = useState(valueMinor);
  const currentRef = useRef(valueMinor);

  useEffect(() => {
    if (reducedMotion || currentRef.current === valueMinor) {
      const id = requestAnimationFrame(() => {
        currentRef.current = valueMinor;
        setRenderedMinor(valueMinor);
      });
      return () => cancelAnimationFrame(id);
    }

    const from = currentRef.current;
    const to = valueMinor;
    const startTs = performance.now();
    const duration = 420;
    let rafId = 0;

    const step = (now: number) => {
      const t = Math.min(1, (now - startTs) / duration);
      const val = Math.round(from + (to - from) * easeOutCubic(t));
      currentRef.current = val;
      setRenderedMinor(val);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [valueMinor, reducedMotion]);

  const effective = reducedMotion ? valueMinor : renderedMinor;

  return (
    <div className="flex min-w-0 flex-1 flex-col items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-center">
      <span className="text-[10px] font-bold uppercase tracking-[0.04em] text-[var(--muted-foreground)]">
        {label}
      </span>
      <span
        data-testid={testId}
        className="min-w-[9ch] font-mono text-sm font-extrabold tabular-nums text-[var(--foreground)] sm:text-base"
      >
        {formatFcredMinor(effective, signed)} <span className="text-[11px] font-bold text-[var(--accent-gold)]">FCRED</span>
      </span>
    </div>
  );
}
