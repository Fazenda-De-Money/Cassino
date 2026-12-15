"use client";

import type { AviadorHistoryEntry } from "@/lib/aviador/use-aviador-game";
import { formatMultiplierX100 } from "@/lib/aviador/flight-math";

interface CrashHistoryBarProps {
  history: readonly AviadorHistoryEntry[];
}

function tierClasses(crashX100: number): string {
  if (crashX100 >= 1000) {
    return "border-[#F43F5E]/60 bg-[#F43F5E]/18 text-[#FDA4AF]";
  }
  if (crashX100 >= 250) {
    return "border-[#E4B779]/60 bg-[#B88245]/24 text-[#FDE68A]";
  }
  return "border-[#34383E] bg-[#1C1E21] text-[#B8B8B8]";
}

export function CrashHistoryBar({ history }: CrashHistoryBarProps) {
  return (
    <div
      className="flex items-center gap-1.5 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      aria-label="Histórico de multiplicadores recentes"
      data-testid="crash-history-bar"
    >
      <span className="shrink-0 text-[10px] font-bold uppercase tracking-[0.14em] text-[#B8B8B8]">
        Histórico
      </span>
      {history.length === 0 ? (
        <span className="rounded-full border border-[#34383E] bg-[#1C1E21] px-2.5 py-0.5 text-[11px] font-medium text-[#B8B8B8]">
          Sem rodadas nesta sessão
        </span>
      ) : (
        history.slice(0, 12).map((entry) => (
          <span
            key={entry.roundId}
            className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${tierClasses(entry.crashX100)}`}
            title={
              entry.cashoutX100
                ? `Retirado em ${formatMultiplierX100(entry.cashoutX100)} · Queda em ${formatMultiplierX100(entry.crashX100)}`
                : `Fim do voo em ${formatMultiplierX100(entry.crashX100)}`
            }
          >
            {formatMultiplierX100(entry.crashX100)}
          </span>
        ))
      )}
    </div>
  );
}
