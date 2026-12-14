"use client";

import { ROULETTE_RED_POCKETS } from "@/lib/renderer/types";
import { ChevronDown, Coins, Info, Pause, Play, Repeat, RotateCcw, SkipForward, Sparkles, XCircle } from "lucide-react";
import { useState } from "react";
import {
  CATALOG_V1_MODELS,
  type EducationalParamInput,
  type EducationalParamValidation,
} from "@/lib/presentation/catalog-v1";
import type { PresentationModelId, VisualPresentationState } from "@/lib/presentation/event-book-types";
import type { SyntheticFixtureEntry } from "@/lib/presentation/fixtures";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";

export interface EmeraldParameterPanelProps {
  modelId: PresentationModelId;
  fixtures: readonly SyntheticFixtureEntry[];
  selectedFixtureId: string;
  paramInput: EducationalParamInput;
  stakeRawInput: string;
  paramValidation: EducationalParamValidation;
  visualState: VisualPresentationState;
  playerMode?: boolean;
  balanceMinor?: number;
  isRequestingRound?: boolean;
  roundError?: string | null;
  onRefillBalance?: () => void;
  onUiClick?: (kind?: "chip" | "select" | "bet") => void;
  onSelectModel: (modelId: PresentationModelId) => void;
  onSelectFixture: (fixtureId: string) => void;
  onChangeMode: (mode: string) => void;
  onChangeStakeRaw: (raw: string) => void;
  onChangeTargetRaw: (raw: string) => void;
  onChangeChoice: (choice: "CARA" | "COROA") => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onSkip: () => void;
  onCancel: () => void;
  onRestoreDefaults: () => void;
  onReplay?: () => void;
}

const MODEL_IDS: readonly PresentationModelId[] = ["roulette_eu", "slots_3x1", "dice", "coinflip", "plinko", "limbo"];

const QUICK_STAKES_MINOR = [100, 500, 1000, 2500, 5000, 10000] as const;

const ROULETTE_BET_BUTTONS: ReadonlyArray<{ mode: string; label: string; mult: string; dotClass?: string }> = [
  { mode: "RED", label: "Vermelho", mult: "2×", dotClass: "bg-[#dc2626]" },
  { mode: "BLACK", label: "Preto", mult: "2×", dotClass: "bg-[#111827] ring-1 ring-[#64748b]" },
  { mode: "EVEN", label: "Par", mult: "2×" },
  { mode: "ODD", label: "Ímpar", mult: "2×" },
  { mode: "DOZEN_1", label: "1ª (1–12)", mult: "3×" },
  { mode: "DOZEN_2", label: "2ª (13–24)", mult: "3×" },
  { mode: "DOZEN_3", label: "3ª (25–36)", mult: "3×" },
  { mode: "STRAIGHT", label: "Pleno 0–36", mult: "36×" },
];

const PLINKO_RISK_BUTTONS: ReadonlyArray<{ mode: string; label: string; maxMult: string }> = [
  { mode: "LOW", label: "Baixo", maxMult: "até 5,5×" },
  { mode: "MEDIUM", label: "Médio", maxMult: "até 13×" },
  { mode: "HIGH", label: "Alto", maxMult: "até 29×" },
];

const LIMBO_TARGET_BUTTONS: ReadonlyArray<{ mode: string; label: string; chance: string }> = [
  { mode: "TARGET_2X", label: "2×", chance: "48%" },
  { mode: "TARGET_4X", label: "4×", chance: "24%" },
  { mode: "TARGET_10X", label: "10×", chance: "9,6%" },
  { mode: "TARGET_25X", label: "25×", chance: "3,84%" },
  { mode: "TARGET_100X", label: "100×", chance: "0,96%" },
];

const DICE_MODE_BUTTONS: ReadonlyArray<{ mode: string; label: string; mult: string }> = [
  { mode: "EXACT", label: "Exata", mult: "5,76×" },
  { mode: "HIGH", label: "Alto 4–6", mult: "1,92×" },
  { mode: "LOW", label: "Baixo 1–3", mult: "1,92×" },
  { mode: "OVER_4", label: "5 ou 6", mult: "2,88×" },
];

function estimateMaxMultiplierX100(modelId: PresentationModelId, mode: string): { prefix: string; x100: number } {
  if (modelId === "plinko") {
    return { prefix: "até ", x100: mode === "HIGH" ? 2900 : mode === "LOW" ? 550 : 1300 };
  }
  if (modelId === "limbo") {
    const map: Record<string, number> = {
      TARGET_2X: 200,
      TARGET_4X: 400,
      TARGET_10X: 1000,
      TARGET_25X: 2500,
      TARGET_100X: 10000,
    };
    return { prefix: "", x100: map[mode] ?? 200 };
  }
  if (modelId === "roulette_eu") {
    if (mode === "STRAIGHT") return { prefix: "", x100: 3600 };
    if (mode.startsWith("DOZEN_")) return { prefix: "", x100: 300 };
    return { prefix: "", x100: 200 };
  }
  if (modelId === "dice") {
    if (mode === "EXACT") return { prefix: "", x100: 576 };
    if (mode === "OVER_4") return { prefix: "", x100: 288 };
    return { prefix: "", x100: 192 };
  }
  if (modelId === "coinflip") return { prefix: "", x100: 196 };
  return { prefix: "até ", x100: 80000 };
}

export function EmeraldParameterPanel({
  modelId,
  fixtures,
  selectedFixtureId,
  paramInput,
  stakeRawInput,
  paramValidation,
  visualState,
  playerMode = false,
  balanceMinor,
  isRequestingRound = false,
  roundError = null,
  onRefillBalance,
  onUiClick,
  onSelectModel,
  onSelectFixture,
  onChangeMode,
  onChangeStakeRaw,
  onChangeTargetRaw,
  onChangeChoice,
  onStart,
  onPause,
  onResume,
  onSkip,
  onCancel,
  onRestoreDefaults,
  onReplay,
}: EmeraldParameterPanelProps) {
  const [rulesOpen, setRulesOpen] = useState(false);
  const spec = CATALOG_V1_MODELS[modelId];

  const isRunning = visualState === "PREPARING" || visualState === "PLAYING" || visualState === "REVEALING";
  const isBusy = isRunning || visualState === "PAUSED";
  const canStart = !isBusy && visualState !== "ERROR" && paramValidation.valid;
  const canPause = visualState === "PLAYING";
  const canResume = visualState === "PAUSED";
  const canSkip = isRunning || visualState === "PAUSED";
  const canCancel = visualState === "PREPARING" || visualState === "PLAYING" || visualState === "PAUSED";
  const canRestore = !isRunning;
  const canReplay = (visualState === "COMPLETED" || visualState === "CANCELLED") && Boolean(onReplay);

  if (playerMode) {
    const safeStake = Number.isInteger(paramInput.stakeMinor) && paramInput.stakeMinor > 0 ? paramInput.stakeMinor : spec.stakeMinMinor;
    const insufficientBalance = typeof balanceMinor === "number" && balanceMinor < safeStake;
    const canBet = canStart && !isRequestingRound && !insufficientBalance;
    const pot = estimateMaxMultiplierX100(modelId, paramInput.mode);
    const potentialMinor = Math.round((safeStake * pot.x100) / 100);
    const maxAllowedMinor =
      typeof balanceMinor === "number" && balanceMinor >= spec.stakeMinMinor
        ? Math.min(spec.stakeMaxMinor, Math.floor(balanceMinor / spec.stakeStepMinor) * spec.stakeStepMinor)
        : spec.stakeMaxMinor;

    const applyStake = (nextMinor: number) => {
      onUiClick?.("chip");
      const clamped = Math.max(spec.stakeMinMinor, Math.min(spec.stakeMaxMinor, nextMinor));
      const aligned = Math.max(spec.stakeMinMinor, Math.floor(clamped / spec.stakeStepMinor) * spec.stakeStepMinor);
      onChangeStakeRaw(String(aligned));
    };

    return (
      <section
        data-testid="educational-parameter-panel"
        aria-label="Controles de aposta"
        className="rounded-2xl border border-[#2f384e] bg-gradient-to-b from-[#232838] to-[#1a1e2b] p-4 shadow-[var(--elev-2)] sm:p-5"
      >
        <div className="space-y-4">
          {/* 1. Valor da aposta */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="live-stake-input" className="text-xs font-extrabold uppercase tracking-[0.05em] text-[var(--muted-foreground)]">
                Valor da aposta
              </label>
              <span className="font-mono text-sm font-black tabular-nums text-[var(--accent-gold)]">
                {Number.isFinite(paramInput.stakeMinor) && paramInput.stakeMinor > 0
                  ? formatFcredMinor(paramInput.stakeMinor)
                  : "—"}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <input
                id="live-stake-input"
                data-testid="param-stake-input"
                type="number"
                inputMode="numeric"
                min={spec.stakeMinMinor}
                max={spec.stakeMaxMinor}
                step={spec.stakeStepMinor}
                value={stakeRawInput}
                disabled={isBusy || isRequestingRound}
                onChange={(e) => onChangeStakeRaw(e.target.value)}
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-[#3a435a] bg-[#121620] px-3 font-mono text-base font-bold tabular-nums text-[#f8fafc] focus:border-[#16b364] focus:outline-none disabled:opacity-50"
              />
              <button
                type="button"
                disabled={isBusy || isRequestingRound}
                onClick={() => applyStake(Math.floor(safeStake / 2))}
                className="min-h-11 rounded-xl border border-[#3a435a] bg-[#252b3d] px-3 text-xs font-black text-[#f8fafc] hover:border-[#16b364] disabled:opacity-50"
              >
                ½
              </button>
              <button
                type="button"
                disabled={isBusy || isRequestingRound}
                onClick={() => applyStake(safeStake * 2)}
                className="min-h-11 rounded-xl border border-[#3a435a] bg-[#252b3d] px-3 text-xs font-black text-[#f8fafc] hover:border-[#16b364] disabled:opacity-50"
              >
                2×
              </button>
              <button
                type="button"
                disabled={isBusy || isRequestingRound}
                onClick={() => applyStake(maxAllowedMinor)}
                className="min-h-11 rounded-xl border border-[#3a435a] bg-[#252b3d] px-2.5 text-[11px] font-black text-[var(--accent-gold)] hover:border-[var(--accent-gold)] disabled:opacity-50"
              >
                MÁX
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              {QUICK_STAKES_MINOR.filter((v) => v <= spec.stakeMaxMinor).map((chipMinor) => {
                const active = paramInput.stakeMinor === chipMinor;
                return (
                  <button
                    key={chipMinor}
                    type="button"
                    data-testid={`stake-chip-${chipMinor}`}
                    aria-pressed={active}
                    disabled={isBusy || isRequestingRound}
                    onClick={() => applyStake(chipMinor)}
                    className={`min-h-11 rounded-lg border px-1.5 text-xs font-extrabold tabular-nums transition-colors disabled:opacity-50 ${
                      active
                        ? "border-[#e5b54d] bg-[#e5b54d]/20 text-[#fde68a]"
                        : "border-[#343c52] bg-[#161a26] text-[#cbd5e1] hover:border-[#16b364]"
                    }`}
                  >
                    {(chipMinor / 100).toFixed(0)} F
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--muted-foreground)]">
              Unidade em centavos FCRED (ex.: 1000 = 10,00 FCRED).
            </p>
          </div>

          {/* 2. Onde apostar (específico por jogo) */}
          <div className="space-y-2 border-t border-[#2f384e] pt-3">
            <span className="block text-xs font-extrabold uppercase tracking-[0.05em] text-[var(--muted-foreground)]">
              {spec.requiresChoice ? "Escolha seu lado" : "Onde apostar"}
            </span>

            <select
              data-testid="param-mode-select"
              value={paramInput.mode}
              disabled={isBusy || isRequestingRound}
              onChange={(e) => onChangeMode(e.target.value)}
              className="sr-only"
              aria-label="Modo da rodada"
            >
              {spec.allowedModes.map((m) => (
                <option key={m} value={m}>
                  {spec.modeLabels[m] ?? m}
                </option>
              ))}
            </select>

            {modelId === "coinflip" && spec.requiresChoice && (
              <div className="grid grid-cols-2 gap-2">
                {spec.requiresChoice.map((c) => {
                  const active = paramInput.choice === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      data-testid={`param-choice-${c}`}
                      aria-pressed={active}
                      disabled={isBusy || isRequestingRound}
                      onClick={() => onChangeChoice(c)}
                      className={`min-h-12 rounded-xl border px-3 py-2 text-center transition-all disabled:opacity-50 ${
                        active
                          ? "border-[#16b364] bg-[#12452b] text-[#ffffff] shadow-[0_0_14px_rgba(22,179,100,0.28)]"
                          : "border-[#343c52] bg-[#161a26] text-[#cbd5e1] hover:border-[#16b364]"
                      }`}
                    >
                      <span className="block text-sm font-black">{c}</span>
                      <span className="block text-[11px] font-bold text-[var(--accent-gold)]">1,96×</span>
                    </button>
                  );
                })}
              </div>
            )}

            {modelId === "plinko" && (
              <div className="grid grid-cols-3 gap-2">
                {PLINKO_RISK_BUTTONS.map((opt) => {
                  const active = paramInput.mode === opt.mode;
                  return (
                    <button
                      key={opt.mode}
                      type="button"
                      data-testid={`bet-mode-${opt.mode}`}
                      aria-pressed={active}
                      disabled={isBusy || isRequestingRound}
                      onClick={() => onChangeMode(opt.mode)}
                      className={`min-h-12 rounded-xl border px-2 py-2 text-center transition-all disabled:opacity-50 ${
                        active
                          ? "border-[#16b364] bg-[#12452b] text-[#ffffff] shadow-[0_0_14px_rgba(22,179,100,0.28)]"
                          : "border-[#343c52] bg-[#161a26] text-[#cbd5e1] hover:border-[#16b364]"
                      }`}
                    >
                      <span className="block text-xs font-black">{opt.label}</span>
                      <span className="block text-[11px] font-bold text-[var(--accent-gold)]">{opt.maxMult}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {modelId === "limbo" && (
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                {LIMBO_TARGET_BUTTONS.map((opt) => {
                  const active = paramInput.mode === opt.mode;
                  return (
                    <button
                      key={opt.mode}
                      type="button"
                      data-testid={`bet-mode-${opt.mode}`}
                      aria-pressed={active}
                      disabled={isBusy || isRequestingRound}
                      onClick={() => onChangeMode(opt.mode)}
                      className={`min-h-12 rounded-xl border px-1.5 py-2 text-center transition-all disabled:opacity-50 ${
                        active
                          ? "border-[#16b364] bg-[#12452b] text-[#ffffff] shadow-[0_0_14px_rgba(22,179,100,0.28)]"
                          : "border-[#343c52] bg-[#161a26] text-[#cbd5e1] hover:border-[#16b364]"
                      }`}
                    >
                      <span className="block text-sm font-black tabular-nums">{opt.label}</span>
                      <span className="block text-[10px] font-bold text-[#94a3b8]">{opt.chance}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {modelId === "dice" && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-1.5">
                  {DICE_MODE_BUTTONS.map((opt) => {
                    const active = paramInput.mode === opt.mode;
                    return (
                      <button
                        key={opt.mode}
                        type="button"
                        data-testid={`bet-mode-${opt.mode}`}
                        aria-pressed={active}
                        disabled={isBusy || isRequestingRound}
                        onClick={() => onChangeMode(opt.mode)}
                        className={`min-h-11 rounded-xl border px-2.5 py-1.5 text-left transition-all disabled:opacity-50 ${
                          active
                            ? "border-[#E4B779] bg-[#B88245]/25 text-[#F2EDE7]"
                            : "border-[#34383E] bg-[#1C1E21] text-[#B8B8B8] hover:border-[#B88245]"
                        }`}
                      >
                        <span className="block text-xs font-black">{opt.label}</span>
                        <span className="block text-[11px] font-bold text-[var(--accent-gold)]">{opt.mult}</span>
                      </button>
                    );
                  })}
                </div>
                {paramInput.mode === "EXACT" && (
                  <div>
                    <span className="mb-1.5 block text-[11px] font-bold text-[var(--muted-foreground)]">
                      Face escolhida (1 a 6)
                    </span>
                    <div className="grid grid-cols-6 gap-1.5">
                      {[1, 2, 3, 4, 5, 6].map((face) => {
                        const active = paramInput.target === face;
                        return (
                          <button
                            key={face}
                            type="button"
                            aria-pressed={active}
                            disabled={isBusy || isRequestingRound}
                            onClick={() => onChangeTargetRaw(String(face))}
                            className={`min-h-11 rounded-lg border text-sm font-black tabular-nums disabled:opacity-50 ${
                              active
                                ? "border-[#e5b54d] bg-[#e5b54d]/25 text-[#fde68a]"
                                : "border-[#343c52] bg-[#161a26] text-[#f8fafc] hover:border-[#16b364]"
                            }`}
                          >
                            {face}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {modelId === "roulette_eu" && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-1.5">
                  {ROULETTE_BET_BUTTONS.map((opt) => {
                    const active = paramInput.mode === opt.mode;
                    return (
                      <button
                        key={opt.mode}
                        type="button"
                        data-testid={`bet-mode-${opt.mode}`}
                        aria-pressed={active}
                        disabled={isBusy || isRequestingRound}
                        onClick={() => onChangeMode(opt.mode)}
                        className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-all disabled:opacity-50 ${
                          active
                            ? "border-[#E4B779] bg-[#B88245]/25 text-[#F2EDE7]"
                            : "border-[#34383E] bg-[#1C1E21] text-[#B8B8B8] hover:border-[#B88245]"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 text-xs font-black">
                          {opt.dotClass && <span aria-hidden="true" className={`h-3 w-3 rounded-full ${opt.dotClass}`} />}
                          <span>{opt.label}</span>
                        </span>
                        <span className="text-[11px] font-bold text-[var(--accent-gold)]">{opt.mult}</span>
                      </button>
                    );
                  })}
                </div>
                {paramInput.mode === "STRAIGHT" && (
                  <div>
                    <span className="mb-1.5 block text-[11px] font-bold text-[var(--muted-foreground)]">
                      Selecione o número na mesa (0 a 36)
                    </span>
                    <div className="grid grid-cols-7 gap-1">
                      {Array.from({ length: 37 }, (_, n) => {
                        const active = paramInput.target === n;
                        const isZero = n === 0;
                        const isRed = ROULETTE_RED_POCKETS.has(n);
                        return (
                          <button
                            key={n}
                            type="button"
                            aria-pressed={active}
                            disabled={isBusy || isRequestingRound}
                            onClick={() => onChangeTargetRaw(String(n))}
                            className={`min-h-11 rounded-md border text-xs font-black tabular-nums disabled:opacity-50 ${
                              active
                                ? "border-[#facc15] ring-2 ring-[#facc15] text-[#ffffff]"
                                : "border-[#343c52] text-[#f8fafc]"
                            } ${isZero ? "bg-[#0d7a47]" : isRed ? "bg-[#991b1b]" : "bg-[#171c28]"}`}
                          >
                            {n}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {modelId === "slots_3x1" && (
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#343c52] bg-[#131722] p-2.5 text-xs font-bold">
                <div className="flex justify-between text-[#f8fafc]"><span>7·7·7</span><span className="text-[var(--accent-gold)]">800×</span></div>
                <div className="flex justify-between text-[#f8fafc]"><span>💎×3</span><span className="text-[var(--accent-gold)]">100×</span></div>
                <div className="flex justify-between text-[#f8fafc]"><span>🔔×3</span><span className="text-[var(--accent-gold)]">50×</span></div>
                <div className="flex justify-between text-[#f8fafc]"><span>🍒×2</span><span className="text-[#34d399]">1,25×</span></div>
              </div>
            )}

            {spec.requiresTargetInt && spec.requiresTargetInt.forModes.includes(paramInput.mode) && (
              <label className="sr-only">
                <span>Alvo</span>
                <input
                  data-testid="param-target-input"
                  type="number"
                  min={spec.requiresTargetInt.min}
                  max={spec.requiresTargetInt.max}
                  value={paramInput.target ?? ""}
                  disabled={isBusy || isRequestingRound}
                  onChange={(e) => onChangeTargetRaw(e.target.value)}
                />
              </label>
            )}
          </div>

          {/* 3. Retorno potencial */}
          <div className="flex items-center justify-between rounded-xl border border-[#e5b54d]/30 bg-[#141822] px-3 py-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#cbd5e1]">
              <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-[#e5b54d]" />
              <span>Retorno potencial</span>
            </span>
            <strong className="font-mono text-sm font-black tabular-nums text-[#fde68a]">
              {pot.prefix}{formatFcredMinor(potentialMinor)}
            </strong>
          </div>

          {!paramValidation.valid && (
            <div
              data-testid="param-validation-error"
              role="alert"
              className="rounded-lg border border-rose-500/70 bg-rose-500/10 px-3 py-2 text-xs font-bold text-[var(--foreground)]"
            >
              {paramValidation.errors[0]}
            </div>
          )}

          {insufficientBalance && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f59e0b]/60 bg-[#2d200e] px-3 py-2 text-xs font-bold text-[#fde68a]"
            >
              <span>Saldo FCRED insuficiente para esta aposta.</span>
              {onRefillBalance && (
                <button
                  type="button"
                  onClick={onRefillBalance}
                  className="min-h-11 rounded-lg bg-[#e5b54d] px-3 text-xs font-black text-[#181205]"
                >
                  +1.000,00 FCRED
                </button>
              )}
            </div>
          )}

          {roundError && (
            <div role="alert" className="rounded-lg border border-rose-500/70 bg-rose-500/10 px-3 py-2 text-xs font-bold text-[#fecaca]">
              {roundError}
            </div>
          )}

          {/* 4. Botão CTA Aposta */}
          <button
            type="button"
            data-testid="start-demo-btn"
            disabled={!canBet}
            onClick={onStart}
            className="cz-motion-interactive cz-touch-control inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E4B779] via-[#C69152] to-[#B88245] px-4 text-base font-black uppercase tracking-[0.04em] text-[#121212] shadow-[0_8px_24px_-6px_rgba(184,130,69,0.55)] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isRequestingRound ? (
              <span>Sorteando...</span>
            ) : isRunning ? (
              <span>Em jogo...</span>
            ) : (
              <>
                <Coins aria-hidden="true" className="h-5 w-5" />
                <span>Apostar {formatFcredMinor(safeStake)}</span>
              </>
            )}
          </button>

          {isBusy && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="skip-result-btn"
                disabled={!canSkip}
                onClick={onSkip}
                className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-2 text-xs font-bold text-[var(--foreground)] disabled:opacity-45"
              >
                <SkipForward aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                <span>Revelar agora</span>
              </button>
              <button
                type="button"
                data-testid="cancel-demo-btn"
                disabled={!canCancel}
                onClick={onCancel}
                className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-2 text-xs font-bold text-[var(--foreground)] disabled:opacity-45"
              >
                <XCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                <span>Cancelar</span>
              </button>
            </div>
          )}

          <p className="text-[11px] font-medium text-[var(--muted-foreground)]">
            Créditos fictícios FCRED · Sem dinheiro real.
          </p>

          <details className="border-t border-[var(--border)] pt-2">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between text-xs font-bold text-[var(--foreground)]">
              <span>Regras, cenários de auditoria e RTP ({spec.rtpLabel})</span>
              <ChevronDown aria-hidden="true" className="h-4 w-4" />
            </summary>
            <div className="mt-2 space-y-3 text-xs text-[var(--muted-foreground)]">
              <p className="font-semibold text-[var(--foreground)]">{spec.distributionSummary}</p>
              <ul className="list-disc space-y-1 pl-4">
                {spec.rulesBulletPoints.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
              <div className="grid gap-1.5">
                {fixtures.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    data-testid={`select-fixture-${entry.id}`}
                    aria-pressed={entry.id === selectedFixtureId}
                    disabled={isBusy}
                    onClick={() => onSelectFixture(entry.id)}
                    className={`min-h-11 rounded-lg border px-3 py-1.5 text-left text-xs font-semibold ${
                      entry.id === selectedFixtureId
                        ? "border-[var(--accent-gold)] bg-[var(--surface)] text-[var(--foreground)]"
                        : "border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
                    }`}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                data-testid="restore-params-btn"
                disabled={!canRestore}
                onClick={onRestoreDefaults}
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-3 text-xs font-bold text-[var(--foreground)]"
              >
                <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Restaurar padrão</span>
              </button>
            </div>
          </details>
        </div>
      </section>
    );
  }

  return (
    <section
      data-testid="educational-parameter-panel"
      aria-label="Painel de parâmetros educacionais"
      className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--elev-1)] sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-[var(--font-display)] text-base font-extrabold text-[var(--foreground)] sm:text-lg">
          Parâmetros Educacionais
        </h2>
        <span className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-bold text-[var(--muted-foreground)]">
          CATALOG_V1 · v{spec.math_version}
        </span>
      </div>

      {/* Seletor de modelo */}
      <div className="mb-4">
        <span className="mb-1.5 block text-xs font-bold uppercase tracking-[0.04em] text-[var(--muted-foreground)]">
          Modelo de simulação
        </span>
        <div role="group" aria-label="Seleção de modelo" className="grid grid-cols-2 gap-2">
          {MODEL_IDS.map((id) => {
            const active = id === modelId;
            return (
              <button
                key={id}
                type="button"
                data-testid={`select-model-${id}`}
                aria-pressed={active}
                disabled={isBusy}
                onClick={() => onSelectModel(id)}
                className={`cz-motion-interactive inline-flex min-h-11 items-center justify-center rounded-lg border px-2.5 text-center text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
                  active
                    ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)] hover:border-[var(--primary)]"
                }`}
              >
                {CATALOG_V1_MODELS[id].title}
              </button>
            );
          })}
        </div>
      </div>

      {/* Seletor de Fixture Congelada */}
      <div className="mb-4">
        <span className="mb-1.5 block text-xs font-bold uppercase tracking-[0.04em] text-[var(--muted-foreground)]">
          Cenário da demonstração (fixture congelada)
        </span>
        <div role="group" aria-label="Seleção de cenário sintético" className="grid gap-2">
          {fixtures.map((entry) => {
            const active = entry.id === selectedFixtureId;
            return (
              <button
                key={entry.id}
                type="button"
                data-testid={`select-fixture-${entry.id}`}
                aria-pressed={active}
                disabled={isBusy}
                onClick={() => onSelectFixture(entry.id)}
                className={`cz-motion-interactive flex min-h-11 flex-col items-start justify-center rounded-lg border px-3 py-2 text-left disabled:cursor-not-allowed disabled:opacity-50 ${
                  active
                    ? "border-[var(--accent-gold)] bg-[var(--surface)] text-[var(--foreground)] ring-1 ring-[var(--accent-gold)]"
                    : "border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)] hover:border-[var(--primary)]"
                }`}
              >
                <span className="text-xs font-extrabold">{entry.label}</span>
                <span className="text-[11px] text-[var(--muted-foreground)]">{entry.description}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Condição / Modo permitido */}
      <div className="mb-3 space-y-3">
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-[var(--foreground)]">
            Condição permitida ({spec.allowedModes.length} no catálogo)
          </span>
          <select
            data-testid="param-mode-select"
            value={paramInput.mode}
            disabled={isBusy}
            onChange={(e) => onChangeMode(e.target.value)}
            className="min-h-11 w-full rounded-lg border border-[var(--input)] bg-[var(--popover)] px-3 text-base text-[var(--foreground)] disabled:opacity-50"
          >
            {spec.allowedModes.map((m) => (
              <option key={m} value={m}>
                {spec.modeLabels[m] ?? m}
              </option>
            ))}
          </select>
        </label>

        {spec.requiresTargetInt && spec.requiresTargetInt.forModes.includes(paramInput.mode) && (
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-[var(--foreground)]">
              Alvo inteiro ({spec.requiresTargetInt.min} a {spec.requiresTargetInt.max})
            </span>
            <input
              data-testid="param-target-input"
              type="number"
              inputMode="numeric"
              min={spec.requiresTargetInt.min}
              max={spec.requiresTargetInt.max}
              value={paramInput.target ?? ""}
              disabled={isBusy}
              onChange={(e) => onChangeTargetRaw(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-[var(--input)] bg-[var(--popover)] px-3 text-base text-[var(--foreground)] disabled:opacity-50"
            />
          </label>
        )}

        {spec.requiresChoice && (
          <div>
            <span className="mb-1 block text-xs font-bold text-[var(--foreground)]">Face de comparação</span>
            <div className="grid grid-cols-2 gap-2">
              {spec.requiresChoice.map((c) => (
                <button
                  key={c}
                  type="button"
                  data-testid={`param-choice-${c}`}
                  aria-pressed={paramInput.choice === c}
                  disabled={isBusy}
                  onClick={() => onChangeChoice(c)}
                  className={`min-h-11 rounded-lg border text-xs font-extrabold disabled:opacity-50 ${
                    paramInput.choice === c
                      ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Parâmetro fictício FCRED */}
        <label className="block">
          <span className="mb-1 flex items-center justify-between text-xs font-bold text-[var(--foreground)]">
            <span>Referência fictícia (centavos de FCRED)</span>
            <span className="text-[11px] font-semibold text-[var(--muted-foreground)]">
              {formatFcredMinor(spec.stakeMinMinor)} – {formatFcredMinor(spec.stakeMaxMinor)}
            </span>
          </span>
          <input
            data-testid="param-stake-input"
            type="number"
            inputMode="numeric"
            min={spec.stakeMinMinor}
            max={spec.stakeMaxMinor}
            step={spec.stakeStepMinor}
            value={stakeRawInput}
            disabled={isBusy}
            onChange={(e) => onChangeStakeRaw(e.target.value)}
            className="min-h-11 w-full rounded-lg border border-[var(--input)] bg-[var(--popover)] px-3 text-base text-[var(--foreground)] disabled:opacity-50"
          />
        </label>
      </div>

      {/* Feedback de validação inline */}
      {!paramValidation.valid && (
        <div
          data-testid="param-validation-error"
          role="alert"
          className="mb-3 rounded-lg border border-rose-500/70 bg-rose-500/10 px-3 py-2 text-xs font-bold text-[var(--foreground)]"
        >
          {paramValidation.errors[0]}
        </div>
      )}

      <p className="mb-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[11px] font-semibold text-[var(--muted-foreground)]">
        Parâmetro fictício FCRED · Sem movimentação de carteira · Valores inválidos bloqueiam o início.
      </p>

      {/* Botões de execução com bloqueio por estado */}
      <div className="space-y-2">
        <button
          type="button"
          data-testid="start-demo-btn"
          disabled={!canStart}
          onClick={onStart}
          className="cz-motion-interactive cz-touch-control inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-extrabold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Play aria-hidden="true" className="h-4 w-4" />
          <span>{isRunning ? "Apresentação em curso..." : "Iniciar demonstração"}</span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="pause-resume-btn"
            disabled={!canPause && !canResume}
            onClick={canResume ? onResume : onPause}
            className="cz-motion-interactive inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-2 text-[11px] font-bold leading-tight text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-45 sm:gap-1.5 sm:px-3 sm:text-xs"
          >
            {canResume ? <Play aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> : <Pause aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
            <span>{canResume ? "Retomar" : "Pausar"}</span>
          </button>

          <button
            type="button"
            data-testid="skip-result-btn"
            disabled={!canSkip}
            onClick={onSkip}
            className="cz-motion-interactive inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-2 text-[11px] font-bold leading-tight text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-45 sm:gap-1.5 sm:px-3 sm:text-xs"
          >
            <SkipForward aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span>Mostrar resultado</span>
          </button>

          <button
            type="button"
            data-testid="cancel-demo-btn"
            disabled={!canCancel}
            onClick={onCancel}
            className="cz-motion-interactive inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-2 py-1 text-center text-[11px] font-bold leading-tight text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-45 sm:gap-1.5 sm:px-3 sm:text-xs"
          >
            <XCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span>Cancelar apresentação</span>
          </button>

          <button
            type="button"
            data-testid="restore-params-btn"
            disabled={!canRestore}
            onClick={onRestoreDefaults}
            className="cz-motion-interactive inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-2 text-[11px] font-bold leading-tight text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-45 sm:gap-1.5 sm:px-3 sm:text-xs"
          >
            <RotateCcw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span>Restaurar</span>
          </button>
        </div>

        {onReplay && (
          <button
            type="button"
            data-testid="panel-replay-btn"
            disabled={!canReplay}
            onClick={onReplay}
            className="cz-motion-interactive cz-touch-control inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--primary)]/50 bg-[var(--surface)] px-3 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Repeat aria-hidden="true" className="h-3.5 w-3.5 text-[var(--primary)]" />
            <span>Replay da mesma fixture</span>
          </button>
        )}
      </div>

      {/* Distribuição e Regras (CATALOG_V1) */}
      <div className="mt-4 border-t border-[var(--border)] pt-3">
        <button
          type="button"
          data-testid="toggle-rules-btn"
          aria-expanded={rulesOpen}
          onClick={() => setRulesOpen((prev) => !prev)}
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--foreground)]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Info aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
            <span>Distribuição e Regras ({spec.title})</span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 transition-transform ${rulesOpen ? "rotate-180" : ""}`}
          />
        </button>

        {rulesOpen && (
          <div
            data-testid="catalog-rules-content"
            className="cz-motion-expand mt-2 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-xs text-[var(--muted-foreground)]"
          >
            <p className="font-semibold text-[var(--foreground)]">{spec.distributionSummary}</p>
            <p>
              Probabilidade elementar: <strong className="text-[var(--foreground)]">{spec.atomProbability}</strong> ·
              RTP teórico: <strong className="text-[var(--foreground)]">{spec.rtpLabel}</strong>
            </p>
            <ul className="list-disc space-y-1 pl-4">
              {spec.rulesBulletPoints.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
