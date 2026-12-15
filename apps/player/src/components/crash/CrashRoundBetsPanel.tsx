"use client";

import { memo, useMemo, useState } from "react";
import { formatFcredMinor } from "@/lib/format/fcred";
import { formatMultiplierX100 } from "@/lib/aviador/flight-math";
import type { SimulatedNpcBet } from "./npc-generator";

export type { SimulatedNpcBet };

type BetsTab = "lobby" | "won" | "lost";

const MAX_VISIBLE_ROWS = 40;

const BetRow = memo(function BetRow({
  bet,
  crashed,
}: {
  bet: SimulatedNpcBet;
  crashed: boolean;
}) {
  const won = bet.cashedOutX100 !== null;
  const payoutMinor = won ? Math.floor((bet.stakeMinor * bet.cashedOutX100!) / 100) : 0;
  const highWin = won && (bet.cashedOutX100 ?? 0) >= 350;

  return (
    <div
      className={
        bet.isRealPlayer
          ? "grid grid-cols-[1.2fr_0.9fr_0.65fr_1.05fr] items-center gap-1 rounded-lg border border-[#E4B779]/80 bg-[#B88245]/22 px-2 py-1.5 text-[11px] transition-colors duration-200"
          : won
            ? highWin
              ? "grid grid-cols-[1.2fr_0.9fr_0.65fr_1.05fr] items-center gap-1 rounded-lg border border-[#E4B779]/65 bg-[#B88245]/20 px-2 py-1.5 text-[11px] transition-colors duration-200"
              : "grid grid-cols-[1.2fr_0.9fr_0.65fr_1.05fr] items-center gap-1 rounded-lg border border-[#34D399]/50 bg-[#10B981]/16 px-2 py-1.5 text-[11px] transition-colors duration-200"
            : "grid grid-cols-[1.2fr_0.9fr_0.65fr_1.05fr] items-center gap-1 rounded-lg border border-transparent bg-[#1A1E26]/70 px-2 py-1.5 text-[11px]"
      }
    >
      <div className="flex min-w-0 items-center gap-1">
        <span className="truncate font-semibold text-[#F2EDE7]">{bet.name}</span>
        {bet.isRealPlayer ? (
          <span className="shrink-0 rounded bg-[#E4B779] px-1 text-[9px] font-black text-[#121212]">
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
});

interface CrashRoundBetsPanelProps {
  bets: readonly SimulatedNpcBet[];
  lobbyOnlineTotal: number;
  crashed: boolean;
}

export function CrashRoundBetsPanel({
  bets,
  lobbyOnlineTotal,
  crashed,
}: CrashRoundBetsPanelProps) {
  const [activeTab, setActiveTab] = useState<BetsTab>("lobby");

  const { activeList, winnersList, losersList, totalMinor } = useMemo(() => {
    let total = 0;
    const active: SimulatedNpcBet[] = [];
    const winners: SimulatedNpcBet[] = [];
    const losers: SimulatedNpcBet[] = [];

    for (const b of bets) {
      total += b.stakeMinor;
      if (b.cashedOutX100 !== null) {
        winners.push(b);
      } else if (crashed) {
        losers.push(b);
      } else {
        active.push(b);
      }
    }

    const byPlayerThenStake = (a: SimulatedNpcBet, b: SimulatedNpcBet) => {
      if (a.isRealPlayer !== b.isRealPlayer) return a.isRealPlayer ? -1 : 1;
      return b.stakeMinor - a.stakeMinor;
    };
    const byPlayerThenMult = (a: SimulatedNpcBet, b: SimulatedNpcBet) => {
      if (a.isRealPlayer !== b.isRealPlayer) return a.isRealPlayer ? -1 : 1;
      return (b.cashedOutX100 ?? 0) - (a.cashedOutX100 ?? 0);
    };

    active.sort(byPlayerThenStake);
    winners.sort(byPlayerThenMult);
    losers.sort(byPlayerThenStake);

    return {
      activeList: active,
      winnersList: winners,
      losersList: losers,
      totalMinor: total,
    };
  }, [bets, crashed]);

  const lobbyWaiting = Math.max(0, lobbyOnlineTotal - bets.length);

  const currentList =
    activeTab === "lobby" ? activeList : activeTab === "won" ? winnersList : losersList;
  const visibleRows = currentList.slice(0, MAX_VISIBLE_ROWS);
  const hiddenCount = Math.max(0, currentList.length - MAX_VISIBLE_ROWS);

  return (
    <aside
      aria-label="Apostas da rodada"
      data-testid="crash-round-bets"
      className="flex h-full min-h-[260px] flex-col overflow-hidden rounded-2xl border border-[#E4B779]/35 bg-[#12151A]/95 shadow-[0_0_24px_rgba(0,0,0,0.5)]"
    >
      {/* Cabeçalho com lobby dinâmico + apostas */}
      <div className="border-b border-[#E4B779]/20 bg-[#181C23] px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#E4B779]">
            Sala ({bets.length} na rodada)
          </h2>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#34383E] bg-[#12151A] px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#B8B8B8]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" aria-hidden="true" />
            {lobbyWaiting} no lobby
          </span>
        </div>
        <p className="mt-0.5 text-[11px] tabular-nums text-[#B8B8B8]">
          Online: <strong className="text-[#F2EDE7]">{lobbyOnlineTotal}</strong> • Volume:{" "}
          <strong className="text-[#E4B779]">{formatFcredMinor(totalMinor)}</strong>
        </p>

        {/* 3 Sub-abas: Lobby / Ganharam / Perderam */}
        <div
          className="mt-2 grid grid-cols-3 gap-1 rounded-xl border border-[#34383E] bg-[#101318] p-1"
          role="tablist"
          aria-label="Filtrar participantes da rodada"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "lobby"}
            onClick={() => setActiveTab("lobby")}
            className={
              activeTab === "lobby"
                ? "rounded-lg bg-[#25282C] py-1 text-[10px] font-extrabold text-[#FDE68A] transition"
                : "rounded-lg py-1 text-[10px] font-semibold text-[#B8B8B8] hover:text-[#F2EDE7]"
            }
          >
            Lobby ({activeList.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "won"}
            onClick={() => setActiveTab("won")}
            className={
              activeTab === "won"
                ? "rounded-lg bg-[#10B981]/25 py-1 text-[10px] font-extrabold text-[#34D399] transition"
                : "rounded-lg py-1 text-[10px] font-semibold text-[#B8B8B8] hover:text-[#34D399]"
            }
          >
            Ganharam ({winnersList.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "lost"}
            onClick={() => setActiveTab("lost")}
            className={
              activeTab === "lost"
                ? "rounded-lg bg-[#F43F5E]/22 py-1 text-[10px] font-extrabold text-[#FDA4AF] transition"
                : "rounded-lg py-1 text-[10px] font-semibold text-[#B8B8B8] hover:text-[#FDA4AF]"
            }
          >
            Perderam ({losersList.length})
          </button>
        </div>
      </div>

      {/* Cabeçalho das colunas */}
      <div className="grid grid-cols-[1.2fr_0.9fr_0.65fr_1.05fr] gap-1 border-b border-[#34383E]/70 px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-wider text-[#B8B8B8]">
        <span>Jogador</span>
        <span className="text-right">Aposta</span>
        <span className="text-right">Mult.</span>
        <span className="text-right">Ganho</span>
      </div>

      {/* Lista filtrada pela aba ativa */}
      <div className="flex flex-1 flex-col gap-1 overflow-y-auto p-1.5 [scrollbar-width:thin]">
        {visibleRows.length === 0 ? (
          <div className="flex flex-1 items-center justify-center py-8 text-center text-xs text-[#B8B8B8]">
            {activeTab === "lobby"
              ? crashed
                ? "Rodada encerrada · preparando próxima..."
                : "Aguardando apostas..."
              : activeTab === "won"
                ? "Nenhum saque nesta rodada ainda"
                : "Aguardando encerramento da rodada"}
          </div>
        ) : (
          <>
            {visibleRows.map((bet) => (
              <BetRow key={bet.id} bet={bet} crashed={crashed} />
            ))}
            {hiddenCount > 0 ? (
              <div className="py-1.5 text-center text-[10px] font-semibold tabular-nums text-[#B8B8B8]">
                + {hiddenCount} outros nesta aba
              </div>
            ) : null}
          </>
        )}
      </div>
    </aside>
  );
}
