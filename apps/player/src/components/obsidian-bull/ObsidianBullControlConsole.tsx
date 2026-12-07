"use client";

import {
  Award,
  BarChart3,
  BookOpen,
  Coins,
  Menu,
  Minus,
  Play,
  Plus,
  RotateCw,
  Trophy,
  Volume2,
  VolumeX,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";

export type BullDrawerTab = "wallet" | "bet" | "auto" | "paytable" | "rules" | "history" | null;

export const BULL_STAKE_STEPS_MINOR = [
  100, 200, 500, 1000, 2000, 2500, 5000, 10000, 25000, 50000, 100000,
] as const;

export interface ObsidianBullControlConsoleProps {
  readonly variant?: "emerald" | "imperial-crimson";
  readonly balanceMinor: number;
  readonly stakeMinor: number;
  readonly lastPayoutMinor: number;
  readonly spinning: boolean;
  readonly busy: boolean;
  readonly quickSpin: boolean;
  readonly soundEnabled: boolean;
  readonly autoRemaining: number;
  readonly menuOpen: boolean;
  readonly onToggleMenu: () => void;
  readonly onToggleTurbo: () => void;
  readonly onToggleSound: () => void;
  readonly onDecreaseBet: () => void;
  readonly onIncreaseBet: () => void;
  readonly onPrimarySpinClick: () => void;
  readonly onOpenDrawer: (tab: Exclude<BullDrawerTab, null>) => void;
}

export function ObsidianBullControlConsole({
  variant = "emerald",
  balanceMinor,
  stakeMinor,
  lastPayoutMinor,
  spinning,
  busy,
  quickSpin,
  soundEnabled,
  autoRemaining,
  menuOpen,
  onToggleMenu,
  onToggleTurbo,
  onToggleSound,
  onDecreaseBet,
  onIncreaseBet,
  onPrimarySpinClick,
  onOpenDrawer,
}: ObsidianBullControlConsoleProps) {
  const autoActive = autoRemaining > 0;
  const betLocked = spinning || busy || autoActive;
  const minStake = BULL_STAKE_STEPS_MINOR[0];
  const maxStake = BULL_STAKE_STEPS_MINOR[BULL_STAKE_STEPS_MINOR.length - 1];
  const isCrimson = variant === "imperial-crimson";
  const shellTone = isCrimson
    ? "border-[#e8b94a]/65 bg-gradient-to-t from-[#160406] via-[#2b090e] to-[#360d13]/96"
    : "border-[#d4a448]/55 bg-gradient-to-t from-[#040a07] via-[#07150e] to-[#091a12]/96";
  const pillBaseTone = isCrimson
    ? "border-[#e8b94a]/45 bg-[#360e15] hover:border-[#fde047]/80"
    : "border-[#d4a448]/40 bg-[#10261b] hover:border-[#fde047]/70";
  const orbBtnTone = isCrimson
    ? "border-[#e8b94a]/70 bg-[#360e15] text-[#fde68a]"
    : "border-[#d4a448]/65 bg-[#0f2419] text-[#fde68a]";
  const spinOrbTone = isCrimson
    ? "border-[#fde047] bg-gradient-to-b from-[#dc2626] via-[#b91c1c] to-[#6b0d14] shadow-[0_0_28px_rgba(239,68,68,0.62),0_4px_14px_rgba(0,0,0,0.72),inset_0_2px_4px_rgba(255,255,255,0.38)] ring-[3px] ring-[#9a6b18]/75"
    : "border-[#fde047] bg-gradient-to-b from-[#22c55e] via-[#15803d] to-[#0b4a24] shadow-[0_0_28px_rgba(34,197,94,0.65),0_4px_14px_rgba(0,0,0,0.72),inset_0_2px_4px_rgba(255,255,255,0.42)] ring-[3px] ring-[#784910]/70";

  return (
    <div
      data-testid="obsidian-bull-control-console"
      onClick={(e) => e.stopPropagation()}
      className={`absolute inset-x-0 bottom-0 z-30 border-t backdrop-blur-[3px] ${shellTone}`}
    >
      <div className="mx-auto w-full px-2 pt-2 pb-2">
        {/* Menu expandido (More Settings 4.1) */}
        {menuOpen && (
          <div
            data-testid="bull-more-settings-bar"
            className={`mb-2 grid grid-cols-5 gap-1 rounded-2xl border p-1.5 shadow-xl ${
              isCrimson ? "border-[#e8b94a]/65 bg-[#29090e]/96" : "border-[#d4a448]/55 bg-[#0d2117]/95"
            }`}
          >
            <button
              type="button"
              data-testid="bull-menu-sound-btn"
              onClick={onToggleSound}
              className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl border border-[#244835] bg-[#0a1811] px-1 py-1 text-[10px] font-bold text-[#e2e8f0] hover:border-[#fde047]/60"
            >
              {soundEnabled ? (
                <Volume2 aria-hidden="true" className="h-4 w-4 text-[#4ade80]" />
              ) : (
                <VolumeX aria-hidden="true" className="h-4 w-4 text-[#cbd5e1]" />
              )}
              <span>{soundEnabled ? "Som ON" : "Mudo"}</span>
            </button>
            <button
              type="button"
              data-testid="bull-menu-paytable-btn"
              onClick={() => onOpenDrawer("paytable")}
              className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl border border-[#244835] bg-[#0a1811] px-1 py-1 text-[10px] font-bold text-[#fde68a] hover:border-[#fde047]/60"
            >
              <BarChart3 aria-hidden="true" className="h-4 w-4 text-[#fbbf24]" />
              <span>Tabela</span>
            </button>
            <button
              type="button"
              data-testid="bull-menu-rules-btn"
              onClick={() => onOpenDrawer("rules")}
              className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl border border-[#244835] bg-[#0a1811] px-1 py-1 text-[10px] font-bold text-[#fde68a] hover:border-[#fde047]/60"
            >
              <BookOpen aria-hidden="true" className="h-4 w-4 text-[#fbbf24]" />
              <span>Regras</span>
            </button>
            <button
              type="button"
              data-testid="bull-menu-history-btn"
              onClick={() => onOpenDrawer("history")}
              className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl border border-[#244835] bg-[#0a1811] px-1 py-1 text-[10px] font-bold text-[#fde68a] hover:border-[#fde047]/60"
            >
              <Award aria-hidden="true" className="h-4 w-4 text-[#fbbf24]" />
              <span>Histórico</span>
            </button>
            <button
              type="button"
              data-testid="bull-menu-close-btn"
              onClick={onToggleMenu}
              className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl border border-[#3a4a41] bg-[#13261c] px-1 py-1 text-[10px] font-bold text-[#f8fafc] hover:border-[#fde047]/60"
            >
              <X aria-hidden="true" className="h-4 w-4" />
              <span>Fechar</span>
            </button>
          </div>
        )}

        {/* Faixa 1: 3 Pílulas de Telemetria (Carteira · Aposta · Prêmio) */}
        <div
          data-testid="arcade-balance-bar"
          className="grid grid-cols-3 gap-1.5 sm:gap-2"
        >
          <button
            type="button"
            data-testid="bull-wallet-pill"
            aria-label={`Carteira ${formatFcredMinor(balanceMinor)}. Abrir opções de carteira`}
            onClick={() => onOpenDrawer("wallet")}
            className={`flex min-h-11 items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-left transition-colors ${pillBaseTone}`}
          >
            <Wallet aria-hidden="true" className="h-4 w-4 shrink-0 text-[#fbbf24]" />
            <span
              data-testid="arcade-balance-value"
              className="truncate font-mono text-xs font-black tabular-nums text-[#f8fafc] sm:text-sm"
            >
              {formatFcredMinor(balanceMinor).replace(" FCRED", "")}
            </span>
          </button>

          <button
            type="button"
            data-testid="bull-bet-pill"
            aria-label={`Aposta atual ${formatFcredMinor(stakeMinor)}. Abrir opções de aposta`}
            onClick={() => onOpenDrawer("bet")}
            className={`flex min-h-11 items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-left transition-colors ${pillBaseTone}`}
          >
            <Coins aria-hidden="true" className="h-4 w-4 shrink-0 text-[#fbbf24]" />
            <span className="truncate font-mono text-xs font-black tabular-nums text-[#fde68a] sm:text-sm">
              {formatFcredMinor(stakeMinor).replace(" FCRED", "")}
            </span>
          </button>

          <button
            type="button"
            data-testid="bull-win-pill"
            aria-label={`Último prêmio ${formatFcredMinor(lastPayoutMinor)}. Abrir histórico`}
            onClick={() => onOpenDrawer("history")}
            className={`flex min-h-11 items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-left transition-colors ${
              lastPayoutMinor > 0
                ? "border-[#fde047]/80 bg-[#153825]"
                : pillBaseTone
            }`}
          >
            <Trophy
              aria-hidden="true"
              className={`h-4 w-4 shrink-0 ${lastPayoutMinor > 0 ? "text-[#fde047]" : "text-[#f59e0b]"}`}
            />
            <span
              className={`truncate font-mono text-xs font-black tabular-nums sm:text-sm ${
                lastPayoutMinor > 0 ? "text-[#86efac]" : "text-[#e2e8f0]"
              }`}
            >
              {formatFcredMinor(lastPayoutMinor).replace(" FCRED", "")}
            </span>
          </button>
        </div>

        {/* Faixa 2: Console Simétrico [TURBO] [−] [GIRAR/STOP] [+] [AUTO] [☰] */}
        <div className="mt-2 flex items-center justify-between gap-1 sm:gap-2">
          <button
            type="button"
            data-testid="obsidian-bull-turbo-btn"
            aria-pressed={quickSpin}
            aria-label={quickSpin ? "Desativar modo Turbo" : "Ativar modo Turbo"}
            onClick={onToggleTurbo}
            className="flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-transform active:scale-95"
          >
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition-colors ${
                quickSpin
                  ? "border-[#fde047] bg-[#422006] text-[#fde047] shadow-[0_0_12px_rgba(250,204,21,0.45)]"
                  : orbBtnTone
              }`}
            >
              <Zap aria-hidden="true" className="h-4 w-4" />
            </span>
            <span className="text-[10px] font-black tracking-wider text-[#fde68a]">TURBO</span>
          </button>

          <button
            type="button"
            data-testid="bull-bet-minus-btn"
            aria-label="Diminuir valor da aposta"
            disabled={betLocked || stakeMinor <= minStake}
            onClick={onDecreaseBet}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-full disabled:opacity-40"
          >
            <span className={`flex h-10 w-10 items-center justify-center rounded-full border-2 transition-colors hover:border-[#fde047] ${orbBtnTone}`}>
              <Minus aria-hidden="true" className="h-4 w-4" />
            </span>
          </button>

          {/* Botão Principal Central Circular GIRAR / PARAR AUTO */}
          <button
            type="button"
            data-testid="obsidian-bull-spin-btn"
            aria-label={
              autoActive
                ? `Parar Auto Spin (${autoRemaining} giros restantes)`
                : spinning
                  ? "Parar rolos rapidamente"
                  : `Girar cilindros · aposta ${formatFcredMinor(stakeMinor)}`
            }
            disabled={busy && !spinning && !autoActive}
            onClick={onPrimarySpinClick}
            className={`flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full border-[3px] p-1 transition-transform hover:scale-105 active:scale-95 disabled:opacity-60 sm:h-[64px] sm:w-[64px] ${spinOrbTone}`}
          >
            {autoActive ? (
              <span className="flex h-full w-full items-center justify-center rounded-full border-2 border-[#fde047]/80 bg-[#0d351e] font-mono text-xl font-black tabular-nums text-[#fef08a]">
                {autoRemaining}
              </span>
            ) : (
              <span className={`flex h-full w-full items-center justify-center rounded-full border border-[#fef08a]/50 text-white ${isCrimson ? "bg-[#7f1d1d]/45" : "bg-[#0f5e31]/40"}`}>
                <RotateCw
                  aria-hidden="true"
                  className={`h-7 w-7 ${spinning ? "animate-spin text-[#fde047]" : "text-white"}`}
                />
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid="bull-bet-plus-btn"
            aria-label="Aumentar valor da aposta"
            disabled={betLocked || stakeMinor >= maxStake}
            onClick={onIncreaseBet}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-full disabled:opacity-40"
          >
            <span className={`flex h-10 w-10 items-center justify-center rounded-full border-2 transition-colors hover:border-[#fde047] ${orbBtnTone}`}>
              <Plus aria-hidden="true" className="h-4 w-4" />
            </span>
          </button>

          <button
            type="button"
            data-testid="bull-auto-btn"
            aria-label="Abrir opções de Auto Spin"
            onClick={() => onOpenDrawer("auto")}
            className="flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-transform active:scale-95"
          >
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition-colors ${
                autoActive
                  ? "border-[#fde047] bg-[#14532d] text-[#86efac] shadow-[0_0_12px_rgba(34,197,94,0.45)]"
                  : orbBtnTone
              }`}
            >
              <Play aria-hidden="true" className="ml-0.5 h-4 w-4" />
            </span>
            <span className="text-[10px] font-black tracking-wider text-[#fde68a]">AUTO</span>
          </button>

          <button
            type="button"
            data-testid="bull-menu-btn"
            aria-expanded={menuOpen}
            aria-label="Mais configurações e menu"
            onClick={onToggleMenu}
            className={`flex min-h-11 min-w-11 items-center justify-center rounded-xl border text-[#f8fafc] transition-colors hover:border-[#fde047]/70 ${
              isCrimson ? "border-[#e8b94a]/45 bg-[#360e15]" : "border-[#244835] bg-[#0f2419]"
            }`}
          >
            <Menu aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
