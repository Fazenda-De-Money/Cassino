"use client";

import { Award } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  ArcadeBalanceBar,
  ArcadeStakeRow,
  type ArcadeHistoryChip,
} from "@/components/portfolio-10d1/ArcadeBettingHud";
import { PortfolioGameShell } from "@/components/portfolio-10d1/PortfolioGameShell";
import { readCsrfToken } from "@/lib/client/api";
import { useSessionBankroll } from "@/lib/client/session-bankroll";
import { JACKPOT_GROUPS } from "@/lib/portfolio-10d1/demo-scenarios";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";
import { startBackgroundSafeLoop } from "@/lib/motion/background-safe-loop";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";

const JACKPOT_MULT_X100: Record<string, number> = {
  esmeralda: 320,
  ouro: 384,
  jade: 480,
  ambar: 640,
  onix: 960,
};

const JACKPOT_SLICES = JACKPOT_GROUPS.reduce<
  Array<(typeof JACKPOT_GROUPS)[number] & { startDeg: number; endDeg: number; midDeg: number }>
>((acc, g) => {
  const startDeg = acc.length > 0 ? acc[acc.length - 1]!.endDeg : 0;
  const sweep = (g.sharePct / 100) * 360;
  return [...acc, { ...g, startDeg, endDeg: startDeg + sweep, midDeg: startDeg + sweep / 2 }];
}, []);

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 4);
}

function arcRingPath(cx: number, cy: number, rOuter: number, rInner: number, a0: number, a1: number): string {
  const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const x1 = (cx + rOuter * Math.cos(rad(a0))).toFixed(2);
  const y1 = (cy + rOuter * Math.sin(rad(a0))).toFixed(2);
  const x2 = (cx + rOuter * Math.cos(rad(a1))).toFixed(2);
  const y2 = (cy + rOuter * Math.sin(rad(a1))).toFixed(2);
  const x3 = (cx + rInner * Math.cos(rad(a1))).toFixed(2);
  const y3 = (cy + rInner * Math.sin(rad(a1))).toFixed(2);
  const x4 = (cx + rInner * Math.cos(rad(a0))).toFixed(2);
  const y4 = (cy + rInner * Math.sin(rad(a0))).toFixed(2);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 ${large} 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 ${large} 0 ${x4} ${y4} Z`;
}

export function JackpotVisualDemo() {
  const prefs = useDemoPreferences();
  const bankroll = useSessionBankroll();

  const [stakeMinor, setStakeMinor] = useState(1000);
  const [chosenGroupId, setChosenGroupId] = useState<string>("esmeralda");
  const [status, setStatus] = useState<"idle" | "spinning" | "won" | "lost">("idle");
  const [rotationDeg, setRotationDeg] = useState(0);
  const [winnerLabel, setWinnerLabel] = useState("Anel");
  const [payoutMinor, setPayoutMinor] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastDeltaMinor, setLastDeltaMinor] = useState<number | null>(null);
  const [history, setHistory] = useState<ArcadeHistoryChip[]>([]);
  const [winVfx, setWinVfx] = useState<{ triggerKey: string | null; payoutMinor: number; multiplierRatio: number }>({
    triggerKey: null,
    payoutMinor: 0,
    multiplierRatio: 1,
  });

  const stopLoopRef = useRef<(() => void) | null>(null);
  const rotRef = useRef(0);

  useEffect(() => {
    return () => {
      stopLoopRef.current?.();
      stopLoopRef.current = null;
    };
  }, []);

  const chosenSlice = JACKPOT_SLICES.find((s) => s.id === chosenGroupId) ?? JACKPOT_SLICES[0]!;

  const handleSpin = async () => {
    if (status === "spinning" || busy) return;
    if (bankroll.balanceMinor < stakeMinor) {
      setErrorMsg("Saldo FCRED insuficiente. Use +1.000 F para recarregar.");
      return;
    }

    const stakeForRun = stakeMinor;
    prefs.getAudio()?.playUiClick("bet");
    setErrorMsg(null);
    setBusy(true);
    setLastDeltaMinor(null);
    bankroll.debit(stakeForRun);

    try {
      const res = await fetch("/api/play/arcade", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": readCsrfToken() },
        body: JSON.stringify({ action: "jackpot_spin", stakeMinor: stakeForRun, chosenGroupId }),
      });
      const data = (await res.json()) as {
        roundId?: string;
        winningGroupId?: string;
        winningLabel?: string;
        multiplierX100?: number;
        payoutMinor?: number;
        won?: boolean;
        error?: string;
      };
      if (!res.ok || !data.roundId || !data.winningGroupId) {
        bankroll.credit(stakeForRun);
        setErrorMsg(data.error ?? "Não foi possível girar o Anel Jackpot.");
        return;
      }

      const roundId = data.roundId;
      const winSlice = JACKPOT_SLICES.find((s) => s.id === data.winningGroupId) ?? JACKPOT_SLICES[0]!;
      const targetOffset = (360 - winSlice.midDeg) % 360;
      const baseTurns = Math.ceil(rotRef.current / 360) * 360 + 1440;
      const targetAngle = baseTurns + targetOffset;
      const pay = data.payoutMinor ?? 0;
      const multRatio = (data.multiplierX100 ?? 0) / 100;
      const won = Boolean(data.won && pay > 0);
      const shortWin = winSlice.label.replace("Grupo ", "");

      const finishSpin = () => {
        if (won) {
          bankroll.credit(pay);
          prefs.getAudio()?.playWinFanfare(multRatio, "arcade");
          setWinVfx({ triggerKey: roundId, payoutMinor: pay, multiplierRatio: multRatio });
        } else {
          prefs.getAudio()?.playUiClick("select");
        }
        setStatus(won ? "won" : "lost");
        setWinnerLabel(shortWin);
        setPayoutMinor(pay);
        setLastDeltaMinor(pay - stakeForRun);
        setHistory((prev) => [{ id: roundId, label: shortWin, won }, ...prev.slice(0, 7)]);
      };

      if (prefs.reducedMotion) {
        rotRef.current = targetAngle;
        setRotationDeg(targetAngle);
        finishSpin();
        return;
      }

      const startAngle = rotRef.current;
      const startTs = performance.now();
      const duration = 2250;
      let lastTick = Math.floor(startAngle / 30);
      setStatus("spinning");

      stopLoopRef.current?.();
      stopLoopRef.current = startBackgroundSafeLoop((now) => {
        const t = Math.min(1, (now - startTs) / duration);
        const eased = easeOutQuart(t);
        const next = startAngle + (targetAngle - startAngle) * eased;
        rotRef.current = next;
        setRotationDeg(next);

        const tickNow = Math.floor(next / 30);
        if (tickNow > lastTick && t < 0.96) {
          lastTick = tickNow;
          prefs.getAudio()?.playWheelTick(1 - t);
        }

        if (t < 1) {
          return true;
        }
        stopLoopRef.current = null;
        finishSpin();
        return false;
      });
    } catch {
      bankroll.credit(stakeForRun);
      setErrorMsg("Falha de conexão com o servidor.");
    } finally {
      setBusy(false);
    }
  };

  const chosenMult = (JACKPOT_MULT_X100[chosenGroupId] ?? 320) / 100;
  const potentialMinor = Math.round(stakeMinor * chosenMult);

  const outcomeText =
    status === "spinning"
      ? "Girando o Anel Jackpot..."
      : status === "won"
        ? `Ponteiro em ${winnerLabel}! Você acertou e ganhou +${formatFcredMinor(payoutMinor)}!`
        : status === "lost"
          ? `Ponteiro em ${winnerLabel} (seu palpite era ${chosenSlice.label.replace("Grupo ", "")})`
          : `Palpite: ${chosenSlice.label} (${chosenMult.toFixed(2).replace(".", ",")}× · Retorno ${formatFcredMinor(potentialMinor)})`;

  const ringStage = (
    <div data-testid="jackpot-visual-stage" className="mx-auto flex w-full max-w-[320px] flex-col items-center gap-2 py-1">
      <div
        aria-hidden="true"
        className="z-10 -mb-3 h-0 w-0 border-x-[9px] border-t-[14px] border-x-transparent border-t-[#e5b54d]"
      />
      <svg viewBox="0 0 300 300" aria-label="Anel circular Jackpot NobreBet" className="h-[246px] w-[246px] select-none sm:h-[268px] sm:w-[268px]">
        <circle cx="150" cy="150" r="140" fill="#0d131a" stroke="#2a3442" strokeWidth="4" />
        <g style={{ transform: `rotate(${rotationDeg.toFixed(2)}deg)`, transformOrigin: "150px 150px" }}>
          {JACKPOT_SLICES.map((s) => {
            const isChosen = s.id === chosenGroupId;
            return (
              <path
                key={s.id}
                d={arcRingPath(150, 150, 132, 76, s.startDeg, s.endDeg)}
                fill={s.color}
                stroke={isChosen ? "#fde047" : "#0d131a"}
                strokeWidth={isChosen ? "3.2" : "2.2"}
                opacity={isChosen ? 1 : 0.82}
              />
            );
          })}
        </g>
        <circle cx="150" cy="150" r="68" fill="#131922" stroke="#e5b54d" strokeWidth="2.5" />
        <text x="150" y="142" textAnchor="middle" fill="#e5b54d" fontSize="11" fontWeight="800">
          {status === "spinning" ? "SORTEANDO" : "SELECIONADO"}
        </text>
        <text x="150" y="164" textAnchor="middle" fill="#f7f8fa" fontSize="15" fontWeight="900">
          {status === "spinning" ? "..." : status === "idle" ? `${chosenMult.toFixed(2).replace(".", ",")}×` : winnerLabel}
        </text>
      </svg>

      <div className="flex flex-wrap justify-center gap-1.5" aria-label="Fatia de probabilidade por grupo">
        {JACKPOT_SLICES.map((s) => {
          const m = ((JACKPOT_MULT_X100[s.id] ?? 320) / 100).toFixed(2).replace(".", ",");
          return (
            <span
              key={s.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-bold"
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
              {s.label.replace("Grupo ", "")}: {s.sharePct}% ({m}×)
            </span>
          );
        })}
      </div>
    </div>
  );

  const fallbackView = (
    <div data-testid="jackpot-fallback" className="space-y-2 p-4 text-center">
      <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent-gold)]">Modo Acessível · Anel Jackpot</p>
      <p className="text-xl font-extrabold">{outcomeText}</p>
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
        disabled={status === "spinning" || busy}
        onChangeStake={(next) => {
          prefs.getAudio()?.playUiClick("chip");
          setStakeMinor(next);
        }}
      />

      <div className="grid grid-cols-5 gap-1" role="group" aria-label="Escolha o grupo no Anel">
        {JACKPOT_SLICES.map((g) => {
          const active = chosenGroupId === g.id;
          const mult = ((JACKPOT_MULT_X100[g.id] ?? 320) / 100).toFixed(1).replace(".", ",");
          return (
            <button
              key={g.id}
              type="button"
              disabled={status === "spinning" || busy}
              aria-pressed={active}
              onClick={() => {
                prefs.getAudio()?.playUiClick("select");
                setChosenGroupId(g.id);
              }}
              className={`min-h-11 rounded-lg border px-1 text-center disabled:opacity-45 ${
                active
                  ? "border-[#E4B779] bg-[#B88245]/25 text-[#F2EDE7] ring-1 ring-[#E4B779]/50"
                  : "border-[#34383E] bg-[#1C1E21] text-[#B8B8B8]"
              }`}
            >
              <span className="flex items-center justify-center gap-1 text-[11px] font-black">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: g.color }} />
                <span className="truncate">{g.label.replace("Grupo ", "")}</span>
              </span>
              <span className="block text-[10px] font-bold text-[var(--accent-gold)]">{mult}×</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={status === "spinning" || busy}
        onClick={() => void handleSpin()}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E4B779] via-[#C69152] to-[#B88245] px-4 text-sm font-black uppercase text-[#121212] shadow-[0_6px_20px_-4px_rgba(184,130,69,0.5)] disabled:opacity-45"
      >
        <Award aria-hidden="true" className="h-4 w-4" />
        <span>
          {status === "spinning"
            ? "Sorteando no anel..."
            : `Apostar ${formatFcredMinor(stakeMinor)} em ${chosenSlice.label.replace("Grupo ", "")}`}
        </span>
      </button>
    </div>
  );

  return (
    <PortfolioGameShell
      title="Anel Jackpot"
      kindLabel="Demonstração Visual Isolada"
      rules={[
        "Anel dividido por pesos exatos (30%, 25%, 20%, 15%, 10%) somando 100% com RTP teórico de 96%.",
        "Escolha uma cor/grupo e aposte; grupos mais raros pagam multiplicadores maiores (até 9,60×).",
        "O resultado é sorteado via CSPRNG no servidor e auditado no painel administrativo.",
      ]}
      soundEnabled={prefs.soundEnabled}
      onToggleSound={prefs.toggleSound}
      reducedMotion={prefs.reducedMotion}
      onToggleReducedMotion={prefs.toggleReducedMotion}
      fallbackActive={prefs.fallbackActive}
      onToggleFallback={prefs.toggleFallback}
      outcomeText={outcomeText}
      outcomeTone={status === "won" ? "win" : status === "spinning" ? "active" : "neutral"}
      balanceBarSlot={
        <ArcadeBalanceBar
          balanceMinor={bankroll.balanceMinor}
          lastDeltaMinor={lastDeltaMinor}
          history={history}
          onRefill={bankroll.refill}
        />
      }
      winVfx={winVfx}
      stageSlot={ringStage}
      fallbackSlot={fallbackView}
      controlsSlot={controls}
    />
  );
}
