"use client";

import { Coins, Flame, Gem, Pickaxe } from "lucide-react";
import { useState } from "react";
import {
  ArcadeBalanceBar,
  ArcadeStakeRow,
  type ArcadeHistoryChip,
} from "@/components/portfolio-10d1/ArcadeBettingHud";
import { PortfolioGameShell } from "@/components/portfolio-10d1/PortfolioGameShell";
import { readCsrfToken } from "@/lib/client/api";
import { useSessionBankroll } from "@/lib/client/session-bankroll";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";

const GRID_SIZE = 25;
const COLS = ["A", "B", "C", "D", "E"] as const;
const MINE_COUNT_OPTIONS = [1, 3, 5, 10, 15] as const;

function coordLabel(idx: number): string {
  return `${COLS[idx % 5]}${Math.floor(idx / 5) + 1}`;
}

export function MinesVisualDemo() {
  const prefs = useDemoPreferences();
  const bankroll = useSessionBankroll();

  const [stakeMinor, setStakeMinor] = useState(1000);
  const [mineCount, setMineCount] = useState<number>(3);
  const [phase, setPhase] = useState<"idle" | "playing" | "exploded" | "cashed_out">("idle");
  const [gameId, setGameId] = useState<string | null>(null);
  const [openedSafe, setOpenedSafe] = useState<readonly number[]>([]);
  const [revealedMines, setRevealedMines] = useState<readonly number[]>([]);
  const [explodedTile, setExplodedTile] = useState<number | null>(null);
  const [currentMultX100, setCurrentMultX100] = useState(100);
  const [nextMultX100, setNextMultX100] = useState(108);
  const [currentPayoutMinor, setCurrentPayoutMinor] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastDeltaMinor, setLastDeltaMinor] = useState<number | null>(null);
  const [history, setHistory] = useState<ArcadeHistoryChip[]>([]);
  const [winVfx, setWinVfx] = useState<{ triggerKey: string | null; payoutMinor: number; multiplierRatio: number }>({
    triggerKey: null,
    payoutMinor: 0,
    multiplierRatio: 1,
  });

  const safeSet = new Set(openedSafe);
  const mineSet = new Set(revealedMines);

  const handleStartRound = async () => {
    if (busy || phase === "playing") return;
    if (bankroll.balanceMinor < stakeMinor) {
      setErrorMsg("Saldo FCRED insuficiente. Use +1.000 F para recarregar.");
      return;
    }

    prefs.getAudio()?.playUiClick("bet");
    setErrorMsg(null);
    setBusy(true);
    setLastDeltaMinor(null);
    bankroll.debit(stakeMinor);

    try {
      const res = await fetch("/api/play/arcade", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": readCsrfToken() },
        body: JSON.stringify({ action: "mines_start", stakeMinor, mineCount }),
      });
      const data = (await res.json()) as {
        gameId?: string;
        nextMultiplierX100?: number;
        error?: string;
      };
      if (!res.ok || !data.gameId) {
        bankroll.credit(stakeMinor);
        setErrorMsg(data.error ?? "Não foi possível iniciar Minas.");
        return;
      }
      setGameId(data.gameId);
      setPhase("playing");
      setOpenedSafe([]);
      setRevealedMines([]);
      setExplodedTile(null);
      setCurrentMultX100(100);
      setNextMultX100(data.nextMultiplierX100 ?? 108);
      setCurrentPayoutMinor(stakeMinor);
    } catch {
      bankroll.credit(stakeMinor);
      setErrorMsg("Falha de conexão com o servidor de jogos.");
    } finally {
      setBusy(false);
    }
  };

  const handleTileClick = async (idx: number) => {
    if (phase !== "playing" || !gameId || busy || safeSet.has(idx)) return;
    setBusy(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/play/arcade", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": readCsrfToken() },
        body: JSON.stringify({ action: "mines_pick", gameId, tileIndex: idx }),
      });
      const data = (await res.json()) as {
        status?: "safe" | "exploded" | "cleared";
        openedSafe?: number[];
        mineIndices?: number[];
        currentMultiplierX100?: number;
        currentPayoutMinor?: number;
        nextMultiplierX100?: number;
        payoutMinor?: number;
        error?: string;
      };
      if (!res.ok || !data.status) {
        setErrorMsg(data.error ?? "Erro ao abrir casa.");
        return;
      }

      if (data.status === "exploded") {
        prefs.getAudio()?.playMinesBoom();
        setPhase("exploded");
        setExplodedTile(idx);
        setRevealedMines(data.mineIndices ?? []);
        setOpenedSafe(data.openedSafe ?? openedSafe);
        setCurrentMultX100(0);
        setCurrentPayoutMinor(0);
        setLastDeltaMinor(-stakeMinor);
        setHistory((prev) => [{ id: gameId, label: "BOOM", won: false }, ...prev.slice(0, 7)]);
        return;
      }

      const nextSafe = data.openedSafe ?? [...openedSafe, idx];
      prefs.getAudio()?.playMinesGem(nextSafe.length);
      setOpenedSafe(nextSafe);
      setCurrentMultX100(data.currentMultiplierX100 ?? 100);

      if (data.status === "cleared") {
        const pay = data.payoutMinor ?? 0;
        const ratio = (data.currentMultiplierX100 ?? 100) / 100;
        bankroll.credit(pay);
        prefs.getAudio()?.playWinFanfare(ratio, "arcade");
        setPhase("cashed_out");
        setRevealedMines(data.mineIndices ?? []);
        setCurrentPayoutMinor(pay);
        setLastDeltaMinor(pay - stakeMinor);
        setWinVfx({ triggerKey: gameId, payoutMinor: pay, multiplierRatio: ratio });
        setHistory((prev) => [
          { id: gameId, label: `${ratio.toFixed(2).replace(".", ",")}×`, won: true },
          ...prev.slice(0, 7),
        ]);
        return;
      }

      setCurrentPayoutMinor(data.currentPayoutMinor ?? stakeMinor);
      setNextMultX100(data.nextMultiplierX100 ?? currentMultX100);
    } catch {
      setErrorMsg("Falha de conexão ao revelar casa.");
    } finally {
      setBusy(false);
    }
  };

  const handleCashout = async () => {
    if (phase !== "playing" || !gameId || busy || openedSafe.length === 0) return;
    setBusy(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/play/arcade", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": readCsrfToken() },
        body: JSON.stringify({ action: "mines_cashout", gameId }),
      });
      const data = (await res.json()) as {
        payoutMinor?: number;
        multiplierX100?: number;
        mineIndices?: number[];
        error?: string;
      };
      if (!res.ok || typeof data.payoutMinor !== "number") {
        setErrorMsg(data.error ?? "Erro ao sacar prêmio.");
        return;
      }

      const pay = data.payoutMinor;
      const mult = (data.multiplierX100 ?? currentMultX100) / 100;
      bankroll.credit(pay);
      prefs.getAudio()?.playCashout(mult >= 3);
      setPhase("cashed_out");
      setRevealedMines(data.mineIndices ?? []);
      setCurrentMultX100(data.multiplierX100 ?? currentMultX100);
      setCurrentPayoutMinor(pay);
      setLastDeltaMinor(pay - stakeMinor);
      setWinVfx({ triggerKey: gameId, payoutMinor: pay, multiplierRatio: mult });
      setHistory((prev) => [
        { id: gameId, label: `${mult.toFixed(2).replace(".", ",")}×`, won: true },
        ...prev.slice(0, 7),
      ]);
    } catch {
      setErrorMsg("Falha de conexão ao encerrar rodada.");
    } finally {
      setBusy(false);
    }
  };

  const multFormatted = `${(currentMultX100 / 100).toFixed(2).replace(".", ",")}×`;
  const nextMultFormatted = `${(nextMultX100 / 100).toFixed(2).replace(".", ",")}×`;

  const outcomeText =
    phase === "playing"
      ? `${openedSafe.length} gemas · Atual ${multFormatted} (${formatFcredMinor(currentPayoutMinor)}) · Próxima ${nextMultFormatted}`
      : phase === "cashed_out"
        ? `Saque confirmado em ${multFormatted}: +${formatFcredMinor(currentPayoutMinor)}!`
        : phase === "exploded"
          ? `Mina atingida em ${coordLabel(explodedTile ?? 0)} · ${openedSafe.length} gemas abertas`
          : `Escolha aposta e minas (${mineCount} minas · 25 casas) e clique em Apostar`;

  const stageBoard = (
    <div data-testid="mines-visual-board" className="mx-auto flex w-full max-w-[368px] flex-col items-center gap-3 py-1">
      <div className="flex w-full items-center justify-between px-1 text-xs font-bold text-[#94a3b8]">
        <span>{mineCount} Minas · {25 - mineCount} Gemas</span>
        <span className="font-mono font-black tabular-nums text-[#fde68a]">
          {phase === "playing" ? `Atual ${multFormatted}` : `Próxima ${nextMultFormatted}`}
        </span>
      </div>

      <div role="group" aria-label="Tabuleiro 5 por 5 de Minas Esmeralda" className="grid w-full grid-cols-5 gap-2">
        {Array.from({ length: GRID_SIZE }, (_, idx) => {
          const isSafe = safeSet.has(idx);
          const isMine = mineSet.has(idx);
          const isBlast = explodedTile === idx;
          const isOpen = isSafe || isMine;
          const label = coordLabel(idx);
          return (
            <button
              key={idx}
              type="button"
              data-testid={`mines-tile-${idx}`}
              onClick={() => void handleTileClick(idx)}
              disabled={phase !== "playing" || isSafe || busy}
              aria-label={isOpen ? `${label}: ${isMine ? "Mina oculta" : "Gema esmeralda"}` : `Revelar casa ${label}`}
              className={`relative flex aspect-square min-h-[48px] items-center justify-center rounded-xl border text-sm font-extrabold transition-all ${
                prefs.reducedMotion ? "" : "duration-150 active:scale-95"
              } ${
                isBlast
                  ? "border-rose-400 bg-gradient-to-br from-[#7f1d1d] to-[#310b0b] text-rose-200 ring-2 ring-rose-500/70"
                  : isMine
                    ? "border-amber-500/60 bg-gradient-to-br from-[#3a2510] to-[#1a120a] text-amber-300"
                    : isSafe
                      ? "border-[#16b364] bg-gradient-to-br from-[#125435] to-[#0a261a] text-[#4ade80] shadow-[0_0_16px_rgba(22,179,100,0.35)]"
                      : phase === "playing"
                        ? "border-[#3a435a] bg-gradient-to-b from-[#262c3d] to-[#151822] text-[#cbd5e1] hover:border-[#f5c451]"
                        : "border-[#2a3144] bg-[#161a24] text-[#64748b] opacity-85"
              }`}
            >
              {isMine ? (
                <Flame aria-hidden="true" className="h-5 w-5" />
              ) : isSafe ? (
                <Gem aria-hidden="true" className="h-5 w-5" />
              ) : (
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-white/15" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  const fallbackView = (
    <div data-testid="mines-fallback" className="space-y-3 p-2 text-sm">
      <div className="flex items-center justify-between font-bold">
        <span>Modo Acessível · {mineCount} Minas</span>
        <span>Gemas: {openedSafe.length} ({multFormatted})</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5 text-center text-xs font-bold">
        {Array.from({ length: GRID_SIZE }, (_, idx) => {
          const isSafe = safeSet.has(idx);
          const isMine = mineSet.has(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => void handleTileClick(idx)}
              disabled={phase !== "playing" || isSafe || busy}
              className="min-h-11 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-1 text-[var(--foreground)]"
            >
              {isMine ? "MINA" : isSafe ? "GEMA" : coordLabel(idx)}
            </button>
          );
        })}
      </div>
    </div>
  );

  const controls = (
    <div className="flex w-full flex-col gap-2.5">
      {errorMsg && (
        <p role="alert" className="rounded-lg border border-rose-500/60 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200">
          {errorMsg}
        </p>
      )}

      <ArcadeStakeRow
        stakeMinor={stakeMinor}
        balanceMinor={bankroll.balanceMinor}
        disabled={phase === "playing" || busy}
        onChangeStake={(next) => {
          prefs.getAudio()?.playUiClick("chip");
          setStakeMinor(next);
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1" role="group" aria-label="Quantidade de minas">
          {MINE_COUNT_OPTIONS.map((cnt) => {
            const active = mineCount === cnt;
            return (
              <button
                key={cnt}
                type="button"
                disabled={phase === "playing" || busy}
                aria-pressed={active}
                onClick={() => {
                  prefs.getAudio()?.playUiClick("select");
                  setMineCount(cnt);
                }}
                className={`min-h-11 rounded-lg border px-2.5 text-xs font-black tabular-nums disabled:opacity-45 ${
                  active
                    ? "border-[#16b364] bg-[#12452b] text-[#ffffff]"
                    : "border-[#343c52] bg-[#161a26] text-[#cbd5e1]"
                }`}
              >
                {cnt}M
              </button>
            );
          })}
        </div>

        {phase === "playing" ? (
          <button
            type="button"
            disabled={openedSafe.length === 0 || busy}
            onClick={() => void handleCashout()}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#facc15] to-[#eab308] px-4 text-sm font-black uppercase text-[#1c1303] shadow-[0_6px_20px_-4px_rgba(250,204,21,0.5)] disabled:opacity-45"
          >
            <Coins aria-hidden="true" className="h-4 w-4" />
            <span>Sacar {formatFcredMinor(currentPayoutMinor)}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleStartRound()}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#22e584] via-[#16b364] to-[#0f9150] px-4 text-sm font-black uppercase text-[#04180d] shadow-[0_6px_20px_-4px_rgba(22,179,100,0.55)] disabled:opacity-45"
          >
            <Pickaxe aria-hidden="true" className="h-4 w-4" />
            <span>Apostar {formatFcredMinor(stakeMinor)}</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <PortfolioGameShell
      title="Minas Esmeralda"
      kindLabel="Demonstração Visual Isolada"
      rules={[
        "Tabuleiro 5×5 sorteado com CSPRNG no servidor ao iniciar a rodada.",
        "Cada gema descoberta aumenta o multiplicador real (RTP teórico 96%).",
        "Você pode sacar o prêmio acumulado a qualquer momento antes de atingir uma mina.",
      ]}
      soundEnabled={prefs.soundEnabled}
      onToggleSound={prefs.toggleSound}
      reducedMotion={prefs.reducedMotion}
      onToggleReducedMotion={prefs.toggleReducedMotion}
      fallbackActive={prefs.fallbackActive}
      onToggleFallback={prefs.toggleFallback}
      outcomeText={outcomeText}
      outcomeTone={phase === "cashed_out" ? "win" : phase === "playing" ? "active" : "neutral"}
      balanceBarSlot={
        <ArcadeBalanceBar
          balanceMinor={bankroll.balanceMinor}
          lastDeltaMinor={lastDeltaMinor}
          history={history}
          onRefill={bankroll.refill}
        />
      }
      winVfx={winVfx}
      stageSlot={stageBoard}
      fallbackSlot={fallbackView}
      controlsSlot={controls}
    />
  );
}
