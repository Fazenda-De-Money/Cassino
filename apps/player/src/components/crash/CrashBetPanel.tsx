"use client";

import { Hand, Minus, Plane, Plus } from "lucide-react";
import type { CashoutMode, FlightPhase } from "@/lib/aviador/use-aviador-game";
import {
  AVIADOR_MIN_CASHOUT_X100,
  formatMultiplierX100,
  payoutForX100,
  stepAutoTarget,
  stepStake,
} from "@/lib/aviador/flight-math";
import { formatFcredMinor } from "@/lib/format/fcred";

const QUICK_STAKES_MINOR = [100, 500, 1000, 2500, 5000] as const;

export interface CrashBetPanelProps {
  phase: FlightPhase;
  mode: CashoutMode;
  stakeMinor: number;
  autoTargetX100: number;
  liveX100: number;
  activeStakeMinor: number;
  minStakeMinor: number;
  maxStakeMinor: number;
  minCashoutX100: number;
  maxCashoutX100: number;
  canBet: boolean;
  betQueued?: boolean;
  onModeChange: (next: CashoutMode) => void;
  onStakeChange: (next: number) => void;
  onAutoTargetChange: (next: number) => void;
  onMainAction: () => void;
}

export function CrashBetPanel({
  phase,
  mode,
  stakeMinor,
  autoTargetX100,
  liveX100,
  activeStakeMinor,
  minStakeMinor,
  maxStakeMinor,
  minCashoutX100,
  maxCashoutX100,
  canBet,
  betQueued = false,
  onModeChange,
  onStakeChange,
  onAutoTargetChange,
  onMainAction,
}: CrashBetPanelProps) {
  const locked = phase === "placing" || phase === "flying" || phase === "cashing";
  const canCashOut = phase === "flying" && liveX100 >= AVIADOR_MIN_CASHOUT_X100;

  let mainLabel = betQueued ? "Cancelar" : "Apostar";
  let mainSub = betQueued ? `Na fila (${formatFcredMinor(stakeMinor)})` : formatFcredMinor(stakeMinor);
  if (phase === "placing") {
    mainLabel = "Decolando";
    mainSub = "aguarde";
  } else if (phase === "flying") {
    mainLabel = "Retirar";
    mainSub = canCashOut ? formatFcredMinor(payoutForX100(activeStakeMinor, liveX100)) : "a partir de 1,01×";
  } else if (phase === "cashing") {
    mainLabel = "Retirando";
    mainSub = "aguarde";
  }

  const mainDisabled =
    phase === "placing" || phase === "cashing" || (phase === "flying" ? !canCashOut : !canBet);

  return (
    <section
      aria-label="Painel de apostas do Aviador"
      className="flex flex-col gap-2 rounded-2xl border border-[#E4B779]/40 bg-gradient-to-b from-[#1A1E25] to-[#111419] p-2.5 shadow-[0_0_28px_rgba(228,183,121,0.1)] sm:gap-2.5 sm:p-3"
      data-testid="crash-bet-panel"
    >
      {/* Toggle Manual / Auto Cashout */}
      <div className="grid grid-cols-2 gap-1 rounded-full border border-[#34383E] bg-[#121212] p-1" role="group" aria-label="Modo de retirada">
        <button
          type="button"
          aria-pressed={mode === "manual"}
          disabled={locked}
          onClick={() => onModeChange("manual")}
          className={
            mode === "manual"
              ? "rounded-full bg-[#25282C] py-1.5 text-xs font-bold text-[#F2EDE7] shadow-sm transition disabled:opacity-50"
              : "rounded-full py-1.5 text-xs font-semibold text-[#B8B8B8] transition hover:text-[#F2EDE7] disabled:opacity-50"
          }
        >
          Manual
        </button>
        <button
          type="button"
          aria-pressed={mode === "auto"}
          disabled={locked}
          onClick={() => onModeChange("auto")}
          className={
            mode === "auto"
              ? "rounded-full bg-[#25282C] py-1.5 text-xs font-bold text-[#E4B779] shadow-sm transition disabled:opacity-50"
              : "rounded-full py-1.5 text-xs font-semibold text-[#B8B8B8] transition hover:text-[#F2EDE7] disabled:opacity-50"
          }
        >
          Auto
        </button>
      </div>

      {/* Valor da aposta + botões - / + */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between rounded-xl border border-[#34383E] bg-[#121212] px-2 py-1.5">
          <button
            type="button"
            aria-label="Diminuir aposta"
            disabled={locked || stakeMinor <= minStakeMinor}
            onClick={() => onStakeChange(Math.max(minStakeMinor, stepStake(stakeMinor, -1)))}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#34383E] bg-[#25282C] text-[#F2EDE7] transition hover:border-[#B88245] active:scale-95 disabled:opacity-40"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="flex flex-col items-center text-center">
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#B8B8B8]">
              Valor da aposta
            </span>
            <span className="text-sm font-extrabold tabular-nums text-[#F2EDE7]" data-testid="crash-stake-display">
              {formatFcredMinor(stakeMinor)}
            </span>
          </div>

          <button
            type="button"
            aria-label="Aumentar aposta"
            disabled={locked || stakeMinor >= maxStakeMinor}
            onClick={() => onStakeChange(Math.min(maxStakeMinor, stepStake(stakeMinor, 1)))}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#34383E] bg-[#25282C] text-[#F2EDE7] transition hover:border-[#B88245] active:scale-95 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Valores rápidos */}
        <div className="grid grid-cols-5 gap-1">
          {QUICK_STAKES_MINOR.map((preset) => {
            const active = stakeMinor === preset;
            return (
              <button
                key={preset}
                type="button"
                disabled={locked || preset < minStakeMinor || preset > maxStakeMinor}
                onClick={() => onStakeChange(preset)}
                className={
                  active
                    ? "rounded-lg border border-[#E4B779] bg-[#B88245]/25 py-1 text-[11px] font-extrabold tabular-nums text-[#FDE68A] transition disabled:opacity-40"
                    : "rounded-lg border border-[#34383E] bg-[#25282C] py-1 text-[11px] font-bold tabular-nums text-[#B8B8B8] transition hover:border-[#B88245] hover:text-[#F2EDE7] disabled:opacity-40"
                }
              >
                {preset / 100} F
              </button>
            );
          })}
        </div>
      </div>

      {/* Controle de Auto Cashout (exibido no modo Auto) */}
      {mode === "auto" ? (
        <div className="flex items-center justify-between rounded-xl border border-[#B88245]/45 bg-[#121212] px-2 py-1.5">
          <button
            type="button"
            aria-label="Diminuir alvo de retirada automática"
            disabled={locked || autoTargetX100 <= minCashoutX100}
            onClick={() =>
              onAutoTargetChange(Math.max(minCashoutX100, stepAutoTarget(autoTargetX100, -1)))
            }
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#34383E] bg-[#25282C] text-[#F2EDE7] transition hover:border-[#E4B779] disabled:opacity-40"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <div className="flex flex-col items-center text-center">
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#E4B779]">
              Auto Cashout
            </span>
            <span className="text-sm font-extrabold tabular-nums text-[#F2EDE7]" data-testid="aviador-auto-target">
              {formatMultiplierX100(autoTargetX100)}
            </span>
          </div>

          <button
            type="button"
            aria-label="Aumentar alvo de retirada automática"
            disabled={locked || autoTargetX100 >= maxCashoutX100}
            onClick={() =>
              onAutoTargetChange(Math.min(maxCashoutX100, stepAutoTarget(autoTargetX100, 1)))
            }
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#34383E] bg-[#25282C] text-[#F2EDE7] transition hover:border-[#E4B779] disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Botão principal Apostar / Retirar */}
      <button
        type="button"
        disabled={mainDisabled}
        onClick={onMainAction}
        data-testid="aviador-main-btn"
        className={
          phase === "flying"
            ? "flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-full border-2 border-[#6EE7B7] bg-gradient-to-b from-[#34D399] via-[#10B981] to-[#047857] px-4 py-2.5 text-[#04140D] shadow-[0_0_26px_rgba(16,185,129,0.45)] transition active:scale-[0.98] disabled:opacity-50"
            : betQueued
              ? "flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-full border-2 border-[#FDA4AF] bg-gradient-to-b from-[#F43F5E] to-[#9F1239] px-4 py-2.5 text-[#FFF1F2] shadow-[0_0_22px_rgba(244,63,94,0.4)] transition active:scale-[0.98]"
              : "flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-full border-2 border-[#FDE68A] bg-gradient-to-b from-[#F5C869] via-[#D49B38] to-[#8A5A18] px-4 py-2.5 text-[#12100C] shadow-[0_0_26px_rgba(245,200,105,0.4)] transition hover:brightness-105 active:scale-[0.98] disabled:opacity-45"
        }
      >
        {phase === "flying" ? (
          <Hand className="h-5 w-5 shrink-0" aria-hidden="true" />
        ) : (
          <Plane className="h-5 w-5 shrink-0" aria-hidden="true" />
        )}
        <span className="flex flex-col items-start leading-tight">
          <span className="text-sm font-black uppercase tracking-wider">{mainLabel}</span>
          <span className="text-[11px] font-bold tabular-nums opacity-90">{mainSub}</span>
        </span>
      </button>

      <p className="text-center text-[10px] text-[#B8B8B8]">
        Aposta manual por voo · FCRED demonstrativo sem dinheiro real
      </p>
    </section>
  );
}
