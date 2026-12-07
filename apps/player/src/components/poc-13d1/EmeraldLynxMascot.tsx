"use client";

import type { VisualPresentationState } from "@/lib/presentation/event-book-types";

export interface EmeraldLynxMascotProps {
  visualState: VisualPresentationState;
  scenarioLabel: string;
  reducedMotion: boolean;
}

const PHASE_COPY: Record<VisualPresentationState, string> = {
  IDLE: "Pronto",
  PREPARING: "Preparando",
  PLAYING: "Em giro",
  REVEALING: "Revelando",
  COMPLETED: "Concluído",
  PAUSED: "Pausado",
  CANCELLED: "Cancelado",
  ERROR: "Recuperando",
};

export function EmeraldLynxMascot({
  visualState,
  scenarioLabel,
  reducedMotion,
}: EmeraldLynxMascotProps) {
  const isMoving = visualState === "PLAYING" || visualState === "PREPARING" || visualState === "REVEALING";

  return (
    <div
      data-testid="poc-emerald-mascot"
      className="relative mx-auto flex w-full items-center justify-between gap-3 rounded-t-2xl border-b border-[var(--accent-gold)]/35 bg-[radial-gradient(circle_at_18%_45%,rgba(22,179,100,0.22),transparent_58%),linear-gradient(180deg,#0d1c17_0%,#101822_55%,#131720_100%)] px-3 py-2.5"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div
          className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border-2 border-[var(--accent-gold)]/75 bg-[#0d1514] shadow-[0_0_18px_rgba(22,179,100,0.22)] sm:h-20 sm:w-20 ${
            reducedMotion ? "" : "transition-transform duration-300"
          } ${isMoving && !reducedMotion ? "-translate-y-0.5 scale-[1.03]" : ""}`}
        >
          <picture>
            <source type="image/avif" srcSet="/art/emerald/poc-13d1/mascot-lynx-emerald.avif" />
            <source type="image/webp" srcSet="/art/emerald/poc-13d1/mascot-lynx-emerald.webp" />
            <img
              src="/art/emerald/poc-13d1/mascot-lynx-emerald.jpg"
              alt="Guardião Lince Esmeralda — mascote original CORE_ZERO"
              width={384}
              height={384}
              className="h-full w-full object-cover"
            />
          </picture>
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs font-extrabold tracking-[0.01em] text-[#f8fafc] sm:text-sm">
            Guardião Esmeralda
          </p>
          <p className="truncate text-[11px] font-semibold text-[#cbd5e1]">{scenarioLabel}</p>
        </div>
      </div>

      <span
        data-testid="poc-mascot-phase"
        className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${
          isMoving
            ? "border-[#e5b54d]/70 bg-[#2a210f] text-[#f7e2a8]"
            : visualState === "COMPLETED"
              ? "border-[#16b364]/70 bg-[#0d3823] text-[#dcfce7]"
              : "border-white/15 bg-[#181e29] text-[#e2e8f0]"
        }`}
      >
        {PHASE_COPY[visualState]}
      </span>
    </div>
  );
}
