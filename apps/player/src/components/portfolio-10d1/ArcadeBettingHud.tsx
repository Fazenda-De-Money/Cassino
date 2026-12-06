"use client";

import { PlusCircle, Wallet } from "lucide-react";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";

export const ARCADE_QUICK_CHIPS = [100, 500, 1000, 2500, 5000, 10000] as const;

export interface ArcadeHistoryChip {
  id: string;
  label: string;
  won: boolean;
}

export function ArcadeBalanceBar({
  balanceMinor,
  lastDeltaMinor,
  history,
  onRefill,
}: {
  balanceMinor: number;
  lastDeltaMinor: number | null;
  history: readonly ArcadeHistoryChip[];
  onRefill: () => void;
}) {
  return (
    <div
      data-testid="arcade-balance-bar"
      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2f384e] bg-[#161a26] px-3.5 py-2.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.04em] text-[#94a3b8]">
          <Wallet aria-hidden="true" className="h-4 w-4 text-[#16b364]" />
          <span>Banca</span>
        </span>
        <strong data-testid="arcade-balance-value" className="font-mono text-sm font-black tabular-nums text-[#f8fafc] sm:text-base">
          {formatFcredMinor(balanceMinor)}
        </strong>
        {lastDeltaMinor !== null && (
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-black tabular-nums ${
              lastDeltaMinor >= 0 ? "bg-[#12452b] text-[#34d399]" : "bg-[#2e2111] text-[#fbbf24]"
            }`}
          >
            {lastDeltaMinor >= 0 ? `+${formatFcredMinor(lastDeltaMinor)}` : formatFcredMinor(lastDeltaMinor)}
          </span>
        )}
        <button
          type="button"
          onClick={onRefill}
          className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[#343c52] bg-[#1f2536] px-2.5 text-xs font-bold text-[#fde68a] hover:border-[#e5b54d]"
        >
          <PlusCircle aria-hidden="true" className="h-3.5 w-3.5" />
          <span>+1.000 F</span>
        </button>
      </div>

      {history.length > 0 && (
        <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none]" aria-label="Últimas jogadas">
          {history.slice(0, 6).map((item) => (
            <span
              key={item.id}
              className={`shrink-0 rounded-md border px-2 py-1 font-mono text-[11px] font-black tabular-nums ${
                item.won
                  ? "border-[#16b364]/60 bg-[#12452b] text-[#86efac]"
                  : "border-[#343c52] bg-[#1c2130] text-[#94a3b8]"
              }`}
            >
              {item.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function ArcadeStakeRow({
  stakeMinor,
  balanceMinor,
  disabled,
  onChangeStake,
}: {
  stakeMinor: number;
  balanceMinor: number;
  disabled: boolean;
  onChangeStake: (nextMinor: number) => void;
}) {
  const apply = (val: number) => {
    const clamped = Math.max(100, Math.min(100000, Math.floor(val / 100) * 100));
    onChangeStake(clamped);
  };

  return (
    <div className="w-full space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-[11px] font-extrabold uppercase tracking-[0.04em] text-[#94a3b8]">
          Aposta: <strong className="font-mono text-[#fde68a]">{formatFcredMinor(stakeMinor)}</strong>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={disabled}
            onClick={() => apply(stakeMinor / 2)}
            className="min-h-11 rounded-lg border border-[#343c52] bg-[#1f2536] px-2.5 text-xs font-black text-[#f8fafc] disabled:opacity-45"
          >
            ½
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => apply(stakeMinor * 2)}
            className="min-h-11 rounded-lg border border-[#343c52] bg-[#1f2536] px-2.5 text-xs font-black text-[#f8fafc] disabled:opacity-45"
          >
            2×
          </button>
          <button
            type="button"
            disabled={disabled || balanceMinor < 100}
            onClick={() => apply(balanceMinor)}
            className="min-h-11 rounded-lg border border-[#343c52] bg-[#1f2536] px-2.5 text-[11px] font-black text-[#fde68a] disabled:opacity-45"
          >
            MÁX
          </button>
        </div>
      </div>

      <div className="grid grid-cols-6 gap-1">
        {ARCADE_QUICK_CHIPS.map((chip) => {
          const active = stakeMinor === chip;
          return (
            <button
              key={chip}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => apply(chip)}
              className={`min-h-11 rounded-lg border text-xs font-black tabular-nums disabled:opacity-45 ${
                active
                  ? "border-[#e5b54d] bg-[#e5b54d]/20 text-[#fde68a]"
                  : "border-[#343c52] bg-[#161a26] text-[#cbd5e1] hover:border-[#16b364]"
              }`}
            >
              {(chip / 100).toFixed(0)} F
            </button>
          );
        })}
      </div>
    </div>
  );
}
