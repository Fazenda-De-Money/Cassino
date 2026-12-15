"use client";

import { Sparkles, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import {
  generateRandomMaskedName,
  randomBrokenStakeMinor,
  toBrokenInt,
} from "@/components/crash/npc-generator";
import { formatFcredMinor } from "@/lib/format/fcred";

interface GameSocialProfile {
  unitLabel: string;
  minPlayers: number;
  maxPlayers: number;
  /** Lista ponderada de multiplicadores altos cabíveis no jogo (ex.: 10x, 100x, 1000x no Plinko). */
  weightedMultipliers: ReadonlyArray<readonly [number, number]>;
}

const PLINKO_PROFILE: GameSocialProfile = {
  unitLabel: "Bolinha",
  minPlayers: 83,
  maxPlayers: 197,
  weightedMultipliers: [
    [10, 34],
    [15, 22],
    [25, 16],
    [40, 10],
    [100, 9],
    [130, 5],
    [420, 2.5],
    [1000, 1.5],
  ],
};

const ROULETTE_PROFILE: GameSocialProfile = {
  unitLabel: "Ficha",
  minPlayers: 64,
  maxPlayers: 148,
  weightedMultipliers: [
    [12, 35],
    [18, 30],
    [36, 35],
  ],
};

const QUICK_TABLE_PROFILE: GameSocialProfile = {
  unitLabel: "Aposta",
  minPlayers: 52,
  maxPlayers: 127,
  weightedMultipliers: [
    [5, 32],
    [10, 30],
    [15, 20],
    [25, 12],
    [50, 6],
  ],
};

const SLOT_PROFILE: GameSocialProfile = {
  unitLabel: "Giro",
  minPlayers: 74,
  maxPlayers: 189,
  weightedMultipliers: [
    [10, 34],
    [15, 22],
    [25, 16],
    [50, 12],
    [100, 9],
    [250, 5],
    [500, 2],
  ],
};

const DEFAULT_ARCADE_PROFILE: GameSocialProfile = {
  unitLabel: "Aposta",
  minPlayers: 68,
  maxPlayers: 174,
  weightedMultipliers: [
    [10, 35],
    [15, 24],
    [25, 16],
    [50, 11],
    [100, 8],
    [250, 4],
    [500, 2],
  ],
};

export function resolveGameSocialProfile(gameKey: string): GameSocialProfile {
  const k = gameKey.toLowerCase();
  if (k.includes("plinko") || k.includes("plink")) return PLINKO_PROFILE;
  if (k.includes("roulette") || k.includes("roleta")) return ROULETTE_PROFILE;
  if (k.includes("coin") || k.includes("cara") || k.includes("dice") || k.includes("dado")) {
    return QUICK_TABLE_PROFILE;
  }
  if (
    k.includes("tiger") ||
    k.includes("tigre") ||
    k.includes("bull") ||
    k.includes("touro") ||
    k.includes("lynx") ||
    k.includes("lince") ||
    k.includes("hare") ||
    k.includes("lebre") ||
    k.includes("slot") ||
    k.includes("lines") ||
    k.includes("ways") ||
    k.includes("cluster") ||
    k.includes("scatter")
  ) {
    return SLOT_PROFILE;
  }
  return DEFAULT_ARCADE_PROFILE;
}

function pickWeightedMultiplier(entries: ReadonlyArray<readonly [number, number]>): number {
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let r = Math.random() * total;
  for (const [mult, weight] of entries) {
    r -= weight;
    if (r <= 0) return mult;
  }
  return entries[0]?.[0] ?? 10;
}

export interface LiveBigWinToast {
  id: string;
  playerName: string;
  unitLabel: string;
  stakeMinor: number;
  multiplier: number;
  payoutMinor: number;
}

function drawBigWinEvent(profile: GameSocialProfile): LiveBigWinToast {
  const multiplier = pickWeightedMultiplier(profile.weightedMultipliers);
  // Para multiplicadores gigantes (100x+), usa apostas mais plausíveis (0,50 a 25,00 FCRED)
  let stakeMinor = randomBrokenStakeMinor();
  if (multiplier >= 100 && stakeMinor > 2500) {
    stakeMinor = [50, 100, 150, 200, 250, 500, 750, 1000, 1500, 2000][
      Math.floor(Math.random() * 10)
    ]!;
  }
  return {
    id: `win-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    playerName: generateRandomMaskedName(),
    unitLabel: profile.unitLabel,
    stakeMinor,
    multiplier,
    payoutMinor: Math.round(stakeMinor * multiplier),
  };
}

/** Badge discreto de quantas pessoas estão jogando na sala (número quebrado dinâmico). */
export function GamePlayersBadge({ gameKey }: { gameKey: string }) {
  const profile = resolveGameSocialProfile(gameKey);
  const [count, setCount] = useState<number>(() =>
    toBrokenInt(
      profile.minPlayers + Math.floor(Math.random() * (profile.maxPlayers - profile.minPlayers + 1)),
      profile.minPlayers,
      profile.maxPlayers,
    ),
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setCount((cur) => {
        const delta = Math.floor((Math.random() - 0.5) * 18); // -9..+8
        return toBrokenInt(cur + delta, profile.minPlayers, profile.maxPlayers);
      });
    }, 5200);
    return () => window.clearInterval(id);
  }, [profile.maxPlayers, profile.minPlayers]);

  return (
    <span
      data-testid="game-players-badge"
      className="inline-flex items-center gap-1.5 rounded-full border border-[#34383E] bg-[#14171D] px-2.5 py-1 text-[11px] font-bold tabular-nums text-[#F2EDE7]"
      title="Jogadores ativos nesta sala"
    >
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#34D399]" aria-hidden="true" />
      <span>{count}</span>
      <span className="hidden text-[#B8B8B8] sm:inline">jogando</span>
    </span>
  );
}

/**
 * Card flutuante efêmero (3 segundos) de grandes ganhos da sala.
 * Não ocupa espaço fixo nem bloqueia interações (pointer-events-none).
 */
export function GameLiveFeedOverlay({ gameKey }: { gameKey: string }) {
  const [toast, setToast] = useState<LiveBigWinToast | null>(null);

  useEffect(() => {
    const profile = resolveGameSocialProfile(gameKey);
    let cancelled = false;
    let showTimer: ReturnType<typeof setTimeout> | null = null;
    let hideTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = (delayMs: number) => {
      showTimer = setTimeout(() => {
        if (cancelled) return;
        const event = drawBigWinEvent(profile);
        setToast(event);
        hideTimer = setTimeout(() => {
          if (cancelled) return;
          setToast(null);
          const nextGap = 4500 + Math.floor(Math.random() * 6500); // 4.5s..11s
          scheduleNext(nextGap);
        }, 3000); // Some automaticamente após 3 segundos
      }, delayMs);
    };

    // Primeira aparição suave após 2.2s–4.5s para dar vida à sala sem poluir o carregamento
    scheduleNext(2200 + Math.floor(Math.random() * 2300));

    return () => {
      cancelled = true;
      if (showTimer) clearTimeout(showTimer);
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, [gameKey]);

  if (!toast) return null;

  const isEpic = toast.multiplier >= 100;

  return (
    <div
      aria-live="polite"
      data-testid="game-live-win-toast"
      className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-30 flex justify-center sm:left-auto sm:justify-end"
    >
      <div
        className={
          isEpic
            ? "flex max-w-[330px] items-center gap-2.5 rounded-2xl border border-[#FDE68A]/85 bg-[#14120D]/92 px-3 py-2 shadow-[0_10px_32px_rgba(245,200,105,0.28)] backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-200"
            : "flex max-w-[320px] items-center gap-2.5 rounded-2xl border border-[#E4B779]/55 bg-[#12151B]/92 px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.55)] backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-200"
        }
      >
        <div
          className={
            isEpic
              ? "flex h-9 min-w-[50px] shrink-0 flex-col items-center justify-center rounded-xl bg-gradient-to-br from-[#FDE68A] via-[#E4B779] to-[#B88245] px-1.5 text-[#121212] shadow-inner"
              : "flex h-9 min-w-[46px] shrink-0 flex-col items-center justify-center rounded-xl border border-[#34D399]/50 bg-[#10B981]/18 px-1.5 text-[#34D399]"
          }
        >
          <span className="text-xs font-black leading-none tabular-nums">
            {toast.multiplier}×
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            {isEpic ? (
              <Trophy aria-hidden="true" className="h-3 w-3 shrink-0 text-[#FDE68A]" />
            ) : (
              <Sparkles aria-hidden="true" className="h-3 w-3 shrink-0 text-[#E4B779]" />
            )}
            <span className="truncate text-xs font-extrabold text-[#F2EDE7]">
              {toast.playerName}
            </span>
          </div>
          <p className="truncate text-[10px] font-medium tabular-nums text-[#B8B8B8]">
            {toast.unitLabel} {formatFcredMinor(toast.stakeMinor)}
          </p>
        </div>

        <div className="shrink-0 text-right">
          <span
            className={
              isEpic
                ? "block text-xs font-black tabular-nums text-[#FDE68A]"
                : "block text-xs font-black tabular-nums text-[#34D399]"
            }
          >
            +{formatFcredMinor(toast.payoutMinor).replace(" FCRED", "")}
          </span>
          <span className="block text-[9px] font-bold uppercase tracking-wider text-[#B8B8B8]">
            FCRED
          </span>
        </div>
      </div>
    </div>
  );
}
