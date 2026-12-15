"use client";

import type { AviadorRoundView } from "@/lib/aviador/contracts";
import { formatMultiplierX100 } from "@/lib/aviador/flight-math";
import { formatFcredMinor } from "@/lib/format/fcred";

interface CrashWinPopupsProps {
  round: AviadorRoundView | null;
  onDismiss?: () => void;
}

/**
 * Feedback de resultado em 3 níveis de vitória + derrota discreta.
 * Disparado exclusivamente após confirmação autoritativa do servidor (`round.state === "SETTLED"`).
 * Nunca bloqueia os controles de aposta nem inventa valores de premiação.
 */
export function CrashWinPopups({ round, onDismiss }: CrashWinPopupsProps) {
  if (!round || round.state !== "SETTLED") return null;

  const isWin = round.cashoutX100 !== null && round.payoutMinor > 0;

  if (!isWin) {
    const crashLabel = formatMultiplierX100(round.crashX100 ?? round.currentX100);
    return (
      <div
        className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3"
        data-testid="crash-result-loss"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-[#F43F5E]/45 bg-[#121212]/90 px-3.5 py-1.5 text-xs font-bold text-[#FDA4AF] backdrop-blur-md">
          <span>Fim do voo em</span>
          <span className="tabular-nums text-[#F2EDE7]">{crashLabel}</span>
        </div>
      </div>
    );
  }

  const x100 = round.cashoutX100 ?? 100;
  const multText = formatMultiplierX100(x100);
  const payoutText = `+${formatFcredMinor(round.payoutMinor)}`;

  // Nível 3: Vitória Excepcional (> 5x)
  if (x100 > 500) {
    return (
      <div
        className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-3"
        data-testid="crash-win-exceptional"
      >
        <button
          type="button"
          onClick={onDismiss}
          className="pointer-events-auto flex flex-col items-center gap-1 rounded-2xl border-2 border-[#F5C869] bg-gradient-to-b from-[#25282C]/95 to-[#121212]/95 px-6 py-3 shadow-[0_0_32px_rgba(228,183,121,0.42)] backdrop-blur-md"
        >
          <span className="rounded-full border border-[#FDE68A]/60 bg-[#B88245]/30 px-3 py-0.5 text-[10px] font-black uppercase tracking-[0.18em] text-[#FDE68A]">
            Grande Retirada
          </span>
          <span className="text-2xl font-black tabular-nums text-[#FDE68A]">{payoutText}</span>
          <span className="rounded-full bg-[#F43F5E]/90 px-3 py-0.5 text-[11px] font-extrabold tabular-nums text-[#FFFBEB]">
            {multText} multiplicador
          </span>
        </button>
      </div>
    );
  }

  // Nível 2: Vitória Relevante (2.5x a 5x)
  if (x100 >= 250) {
    return (
      <div
        className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-3"
        data-testid="crash-win-relevant"
      >
        <button
          type="button"
          onClick={onDismiss}
          className="pointer-events-auto flex flex-col items-center gap-0.5 rounded-xl border border-[#E4B779] bg-[#1C1E21]/95 px-5 py-2.5 shadow-[0_0_22px_rgba(184,130,69,0.38)] backdrop-blur-md"
        >
          <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#E4B779]">
            Ótima Retirada
          </span>
          <span className="text-xl font-black tabular-nums text-[#F2EDE7]">{payoutText}</span>
          <span className="text-[11px] font-bold tabular-nums text-[#E4B779]">{multText}</span>
        </button>
      </div>
    );
  }

  // Nível 1: Vitória Normal (< 2.5x)
  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3"
      data-testid="crash-win-normal"
    >
      <div className="inline-flex items-center gap-2 rounded-full border border-[#E4B779]/70 bg-[#1C1E21]/92 px-3.5 py-1.5 shadow-[0_0_14px_rgba(184,130,69,0.3)] backdrop-blur-md">
        <span className="rounded-full bg-[#B88245] px-2 py-0.5 text-[11px] font-black tabular-nums text-[#121212]">
          {multText}
        </span>
        <span className="text-xs font-extrabold tabular-nums text-[#FDE68A]">{payoutText}</span>
      </div>
    </div>
  );
}
