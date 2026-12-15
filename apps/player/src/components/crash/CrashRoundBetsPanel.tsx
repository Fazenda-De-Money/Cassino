"use client";

import { formatFcredMinor } from "@/lib/format/fcred";
import { formatMultiplierX100 } from "@/lib/aviador/flight-math";

export interface SimulatedNpcBet {
  id: string;
  name: string;
  stakeMinor: number;
  targetCashoutX100: number;
  cashedOutX100: number | null;
  isRealPlayer?: boolean;
}

export const NPC_NAMES = [
  "LucasM***",
  "Rafa***",
  "AnaC***",
  "Gui***",
  "PedroS***",
  "Mari***",
  "BrunoK***",
  "Vitória***",
  "ThiagoR***",
  "Camila***",
  "Matheus***",
  "JúliaF***",
  "Felipe***",
  "Larissa***",
] as const;

const NPC_STAKES_MINOR = [100, 500, 1000, 1500, 2000, 2500, 5000, 10000] as const;

export function createNpcBet(index: number, seedOffset: number): SimulatedNpcBet {
  const name = NPC_NAMES[(index + seedOffset) % NPC_NAMES.length]!;
  const stakeMinor = NPC_STAKES_MINOR[(index * 3 + seedOffset) % NPC_STAKES_MINOR.length]!;
  // Maioria entre 1.15x e 3.80x; ~22% entre 4.00x e 15.00x
  const r = Math.random();
  const targetCashoutX100 =
    r < 0.78
      ? Math.round(115 + Math.random() * 265)
      : Math.round(400 + Math.random() * 1100);
  return {
    id: `npc-${seedOffset}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    stakeMinor,
    targetCashoutX100,
    cashedOutX100: null,
  };
}

interface CrashRoundBetsPanelProps {
  bets: readonly SimulatedNpcBet[];
  crashed: boolean;
}

export function CrashRoundBetsPanel({ bets, crashed }: CrashRoundBetsPanelProps) {
  const totalMinor = bets.reduce((acc, b) => acc + b.stakeMinor, 0);

  return (
    <aside
      aria-label="Apostas da rodada"
      data-testid="crash-round-bets"
      className="flex h-full min-h-[240px] flex-col overflow-hidden rounded-2xl border border-[#E4B779]/35 bg-[#12151A]/95 shadow-[0_0_24px_rgba(0,0,0,0.5)]"
    >
      <div className="border-b border-[#E4B779]/20 bg-[#181C23] px-3 py-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#E4B779]">
            Apostas da Rodada ({bets.length})
          </h2>
        </div>
        <p className="mt-0.5 text-[11px] tabular-nums text-[#B8B8B8]">
          Total: <strong className="text-[#F2EDE7]">{bets.length} Jogadores</strong> •{" "}
          <strong className="text-[#E4B779]">{formatFcredMinor(totalMinor)}</strong>
        </p>
      </div>

      {/* Cabeçalho das colunas */}
      <div className="grid grid-cols-[1.15fr_0.95fr_0.65fr_1.05fr] gap-1 border-b border-[#34383E]/70 px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-wider text-[#B8B8B8]">
        <span>Jogador</span>
        <span className="text-right">Aposta</span>
        <span className="text-right">Mult.</span>
        <span className="text-right">Ganho</span>
      </div>

      {/* Lista rolável */}
      <div className="flex flex-1 flex-col gap-1 overflow-y-auto p-1.5 [scrollbar-width:thin]">
        {bets.length === 0 ? (
          <div className="flex flex-1 items-center justify-center py-8 text-xs text-[#B8B8B8]">
            Aguardando apostas...
          </div>
        ) : (
          bets.map((bet) => {
            const won = bet.cashedOutX100 !== null;
            const payoutMinor = won ? Math.floor((bet.stakeMinor * bet.cashedOutX100!) / 100) : 0;
            const highWin = won && (bet.cashedOutX100 ?? 0) >= 350;
            return (
              <div
                key={bet.id}
                className={
                  bet.isRealPlayer
                    ? "grid grid-cols-[1.15fr_0.95fr_0.65fr_1.05fr] items-center gap-1 rounded-lg border border-[#E4B779]/75 bg-[#B88245]/20 px-2 py-1.5 text-[11px] transition-all"
                    : won
                      ? highWin
                        ? "grid grid-cols-[1.15fr_0.95fr_0.65fr_1.05fr] items-center gap-1 rounded-lg border border-[#E4B779]/60 bg-[#B88245]/18 px-2 py-1.5 text-[11px] transition-all"
                        : "grid grid-cols-[1.15fr_0.95fr_0.65fr_1.05fr] items-center gap-1 rounded-lg border border-[#34D399]/45 bg-[#10B981]/14 px-2 py-1.5 text-[11px] transition-all"
                      : "grid grid-cols-[1.15fr_0.95fr_0.65fr_1.05fr] items-center gap-1 rounded-lg border border-transparent bg-[#1A1E26]/70 px-2 py-1.5 text-[11px] transition-all"
                }
              >
                <div className="flex min-w-0 items-center gap-1">
                  <span className="truncate font-semibold text-[#F2EDE7]">{bet.name}</span>
                  {bet.isRealPlayer ? (
                    <span className="shrink-0 rounded bg-[#E4B779] px-1 py-0.2 text-[9px] font-black text-[#121212]">
                      Você
                    </span>
                  ) : null}
                </div>

                <span className="truncate text-right font-semibold tabular-nums text-[#F2EDE7]">
                  {formatFcredMinor(bet.stakeMinor).replace(" FCRED", "")}
                </span>

                <span
                  className={
                    won
                      ? highWin
                        ? "text-right font-extrabold tabular-nums text-[#FDE68A]"
                        : "text-right font-extrabold tabular-nums text-[#34D399]"
                      : "text-right tabular-nums text-[#B8B8B8]"
                  }
                >
                  {won ? formatMultiplierX100(bet.cashedOutX100!) : "—"}
                </span>

                <span className="truncate text-right tabular-nums">
                  {won ? (
                    <span className={highWin ? "font-extrabold text-[#FDE68A]" : "font-extrabold text-[#34D399]"}>
                      +{formatFcredMinor(payoutMinor).replace(" FCRED", "")}
                    </span>
                  ) : crashed ? (
                    <span className="rounded border border-[#F43F5E]/35 bg-[#F43F5E]/10 px-1.5 py-0.5 text-[9px] font-bold text-[#FDA4AF]">
                      Sem ganho
                    </span>
                  ) : (
                    <span className="rounded border border-[#E4B779]/35 bg-[#121212]/70 px-1.5 py-0.5 text-[9px] font-semibold text-[#E4B779]">
                      Apostado
                    </span>
                  )}
                </span>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
