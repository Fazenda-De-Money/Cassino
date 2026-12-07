"use client";

import { Coins, Rocket } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArcadeBalanceBar,
  ArcadeStakeRow,
  type ArcadeHistoryChip,
} from "@/components/portfolio-10d1/ArcadeBettingHud";
import { PortfolioGameShell } from "@/components/portfolio-10d1/PortfolioGameShell";
import { useSessionBankroll } from "@/lib/client/session-bankroll";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";
import { startBackgroundSafeLoop } from "@/lib/motion/background-safe-loop";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";

const X0 = 28;
const Y0 = 186;
const W = 304;
const H = 148;
const AUTO_CASHOUT_OPTIONS = [0, 150, 200, 300, 500, 1000] as const;

function buildCurveGeometry(currentX100: number) {
  const maxShownX100 = Math.max(250, currentX100 * 1.15);
  const ratio = Math.min(1, Math.log(currentX100 / 100) / Math.log(maxShownX100 / 100));
  const steps = 28;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const px = X0 + W * 0.92 * t;
    const py = Y0 - H * ratio * Math.pow(t, 1.55);
    pts.push({ x: Number(px.toFixed(1)), y: Number(py.toFixed(1)) });
  }
  const last = pts[pts.length - 1] ?? { x: X0, y: Y0 };
  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const areaPath = `${linePath} L ${last.x} ${Y0} L ${X0} ${Y0} Z`;
  return { last, linePath, areaPath };
}

export function CrashVisualDemo() {
  const prefs = useDemoPreferences();
  const bankroll = useSessionBankroll();

  const [stakeMinor, setStakeMinor] = useState(1000);
  const [autoCashoutX100, setAutoCashoutX100] = useState<number>(200);
  const [status, setStatus] = useState<"idle" | "running" | "cashed_out" | "crashed">("idle");
  const [displayX100, setDisplayX100] = useState(100);
  const [crashPointX100, setCrashPointX100] = useState(100);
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
  const gameIdRef = useRef<string | null>(null);
  const settledRef = useRef(false);
  const currentX100Ref = useRef(100);

  useEffect(() => {
    return () => {
      stopLoopRef.current?.();
      stopLoopRef.current = null;
      prefs.getAudio()?.stopContinuous();
    };
  }, [prefs]);

  const settleFlight = useCallback(
    async (gId: string, cashoutX100: number | null, stakeForRun: number, targetCrashX100: number) => {
      if (settledRef.current) return;
      settledRef.current = true;
      stopLoopRef.current?.();
      stopLoopRef.current = null;

      try {
        const res = await fetch("/api/play/arcade", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "crash_settle",
            gameId: gId,
            cashedOutAtX100: cashoutX100,
          }),
        });
        const data = (await res.json()) as {
          won?: boolean;
          payoutMinor?: number;
          settledMultiplierX100?: number;
          crashPointX100?: number;
        };

        const finalCrash = data.crashPointX100 ?? targetCrashX100;
        const pay = data.payoutMinor ?? 0;
        setCrashPointX100(finalCrash);

        if (data.won && pay > 0) {
          const settledMult = data.settledMultiplierX100 ?? cashoutX100 ?? 101;
          bankroll.credit(pay);
          prefs.getAudio()?.playCashout(settledMult >= 300);
          setStatus("cashed_out");
          setDisplayX100(settledMult);
          setPayoutMinor(pay);
          setLastDeltaMinor(pay - stakeForRun);
          setWinVfx({ triggerKey: gId, payoutMinor: pay, multiplierRatio: settledMult / 100 });
          setHistory((prev) => [
            { id: gId, label: `${(settledMult / 100).toFixed(2).replace(".", ",")}×`, won: true },
            ...prev.slice(0, 7),
          ]);
        } else {
          prefs.getAudio()?.playCrashBoom();
          setStatus("crashed");
          setDisplayX100(finalCrash);
          setPayoutMinor(0);
          setLastDeltaMinor(-stakeForRun);
          setHistory((prev) => [
            { id: gId, label: `${(finalCrash / 100).toFixed(2).replace(".", ",")}×`, won: false },
            ...prev.slice(0, 7),
          ]);
        }
      } catch {
        setErrorMsg("Erro ao liquidar rodada do Crash.");
        setStatus("crashed");
      }
    },
    [bankroll, prefs],
  );

  const handleStart = async () => {
    if (status === "running" || busy) return;
    if (bankroll.balanceMinor < stakeMinor) {
      setErrorMsg("Saldo FCRED insuficiente. Use +1.000 F para recarregar.");
      return;
    }

    const stakeForRun = stakeMinor;
    prefs.getAudio()?.playUiClick("bet");
    setErrorMsg(null);
    setBusy(true);
    setLastDeltaMinor(null);
    setPayoutMinor(0);
    bankroll.debit(stakeForRun);

    try {
      const res = await fetch("/api/play/arcade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "crash_start", stakeMinor: stakeForRun }),
      });
      const data = (await res.json()) as {
        gameId?: string;
        crashPointX100?: number;
        error?: string;
      };
      if (!res.ok || !data.gameId || typeof data.crashPointX100 !== "number") {
        bankroll.credit(stakeForRun);
        setErrorMsg(data.error ?? "Não foi possível iniciar Crash.");
        return;
      }

      const gId = data.gameId;
      const targetCrash = data.crashPointX100;
      gameIdRef.current = gId;
      settledRef.current = false;
      currentX100Ref.current = 100;
      setCrashPointX100(targetCrash);

      if (prefs.reducedMotion) {
        if (autoCashoutX100 > 0 && targetCrash >= autoCashoutX100) {
          void settleFlight(gId, autoCashoutX100, stakeForRun, targetCrash);
        } else {
          void settleFlight(gId, null, stakeForRun, targetCrash);
        }
        return;
      }

      setStatus("running");
      setDisplayX100(100);
      prefs.getAudio()?.playCrashStart();
      const startTs = performance.now();
      stopLoopRef.current?.();
      stopLoopRef.current = startBackgroundSafeLoop((now) => {
        if (settledRef.current) return false;
        const elapsedSec = (now - startTs) / 1000;
        const multFloat = Math.pow(Math.E, 0.16 * elapsedSec);
        const liveX100 = Math.max(100, Math.round(multFloat * 100));
        currentX100Ref.current = liveX100;
        prefs.getAudio()?.updateCrashPitch(liveX100 / 100);

        if (autoCashoutX100 > 0 && liveX100 >= autoCashoutX100 && targetCrash >= autoCashoutX100) {
          void settleFlight(gId, autoCashoutX100, stakeForRun, targetCrash);
          return false;
        }
        if (liveX100 >= targetCrash) {
          void settleFlight(gId, null, stakeForRun, targetCrash);
          return false;
        }

        setDisplayX100(liveX100);
        return true;
      });
    } catch {
      bankroll.credit(stakeForRun);
      setErrorMsg("Falha de conexão com o servidor.");
    } finally {
      setBusy(false);
    }
  };

  const handleManualCashout = () => {
    if (status !== "running" || !gameIdRef.current || settledRef.current) return;
    const cashX100 = Math.max(101, Math.min(crashPointX100, currentX100Ref.current));
    void settleFlight(gameIdRef.current, cashX100, stakeMinor, crashPointX100);
  };

  const geom = buildCurveGeometry(displayX100);
  const displayFormatted = `${(displayX100 / 100).toFixed(2).replace(".", ",")}×`;
  const strokeColor = status === "crashed" ? "#fb7185" : status === "cashed_out" ? "#34d399" : "#16b364";

  const outcomeText =
    status === "running"
      ? `Voo em curso · ${displayFormatted} (${formatFcredMinor(Math.round((stakeMinor * displayX100) / 100))})`
      : status === "cashed_out"
        ? `Saque realizado em ${displayFormatted}: +${formatFcredMinor(payoutMinor)}!`
        : status === "crashed"
          ? `Crash em ${(crashPointX100 / 100).toFixed(2).replace(".", ",")}× · tente sacar antes da quebra`
          : "Defina sua aposta, escolha Auto-Cashout opcional e decole";

  const crashStage = (
    <div data-testid="crash-visual-stage" className="relative mx-auto w-full max-w-[440px] py-1">
      <svg viewBox="0 0 360 220" aria-label="Curva exponencial Crash Multiplicador" className="w-full select-none">
        <defs>
          <linearGradient id="czCrashArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.38" />
            <stop offset="100%" stopColor="#0f171a" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <rect x="6" y="8" width="348" height="204" rx="14" fill="#0d131a" stroke="#24303c" strokeWidth="1.5" />
        {[66, 106, 146, 186].map((y) => (
          <line key={y} x1="28" y1={y} x2="332" y2={y} stroke="#1f2a35" strokeWidth="1" strokeDasharray="4 4" />
        ))}
        <line x1="28" y1="30" x2="28" y2="186" stroke="#2b3947" strokeWidth="1.5" />
        <line x1="28" y1="186" x2="332" y2="186" stroke="#2b3947" strokeWidth="1.5" />

        {displayX100 > 100 && <path d={geom.areaPath} fill="url(#czCrashArea)" />}
        {displayX100 > 100 && (
          <path d={geom.linePath} fill="none" stroke={strokeColor} strokeWidth="3.8" strokeLinecap="round" />
        )}
        <circle
          cx={geom.last.x}
          cy={geom.last.y}
          r={status === "crashed" ? 7 : 6}
          fill={status === "crashed" ? "#fb7185" : "#facc15"}
          stroke="#0d131a"
          strokeWidth="2"
        />

        <text
          x="184"
          y="96"
          textAnchor="middle"
          fill={status === "crashed" ? "#fb7185" : status === "cashed_out" ? "#34d399" : "#f7f8fa"}
          fontSize="36"
          fontWeight="900"
        >
          {displayFormatted}
        </text>
        <text x="184" y="120" textAnchor="middle" fill="#b4bcd0" fontSize="11.5" fontWeight="700">
          {status === "running"
            ? "Subindo..."
            : status === "cashed_out"
              ? `Sacou +${formatFcredMinor(payoutMinor)}`
              : status === "crashed"
                ? `Quebrou em ${(crashPointX100 / 100).toFixed(2).replace(".", ",")}×`
                : autoCashoutX100 > 0
                  ? `Auto-Saque em ${(autoCashoutX100 / 100).toFixed(2).replace(".", ",")}×`
                  : "Saque manual"}
        </text>
      </svg>
    </div>
  );

  const fallbackView = (
    <div data-testid="crash-fallback" className="space-y-2 p-4 text-center">
      <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent-gold)]">Modo Acessível · Crash</p>
      <p className="text-3xl font-extrabold tabular-nums">{displayFormatted}</p>
      <p className="text-xs text-[var(--muted-foreground)]">{outcomeText}</p>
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
        disabled={status === "running" || busy}
        onChangeStake={(next) => {
          prefs.getAudio()?.playUiClick("chip");
          setStakeMinor(next);
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1" role="group" aria-label="Auto-Saque">
          {AUTO_CASHOUT_OPTIONS.map((opt) => {
            const active = autoCashoutX100 === opt;
            return (
              <button
                key={opt}
                type="button"
                disabled={status === "running" || busy}
                aria-pressed={active}
                onClick={() => {
                  prefs.getAudio()?.playUiClick("select");
                  setAutoCashoutX100(opt);
                }}
                className={`min-h-11 rounded-lg border px-2 text-xs font-black tabular-nums disabled:opacity-45 ${
                  active
                    ? "border-[#16b364] bg-[#12452b] text-[#ffffff]"
                    : "border-[#343c52] bg-[#161a26] text-[#cbd5e1]"
                }`}
              >
                {opt === 0 ? "Manual" : `${(opt / 100).toFixed(opt % 100 === 0 ? 0 : 1)}×`}
              </button>
            );
          })}
        </div>

        {status === "running" ? (
          <button
            type="button"
            onClick={handleManualCashout}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#facc15] to-[#eab308] px-4 text-sm font-black uppercase text-[#1c1303] shadow-[0_6px_20px_-4px_rgba(250,204,21,0.55)]"
          >
            <Coins aria-hidden="true" className="h-4 w-4" />
            <span>Sacar {displayFormatted}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleStart()}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#22e584] via-[#16b364] to-[#0f9150] px-4 text-sm font-black uppercase text-[#04180d] shadow-[0_6px_20px_-4px_rgba(22,179,100,0.55)] disabled:opacity-45"
          >
            <Rocket aria-hidden="true" className="h-4 w-4" />
            <span>Apostar {formatFcredMinor(stakeMinor)}</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <PortfolioGameShell
      title="Crash Multiplicador"
      kindLabel="Demonstração Visual Isolada"
      rules={[
        "Ponto de crash sorteado por CSPRNG no servidor antes da decolagem (RTP teórico 96%).",
        "Você pode clicar em Sacar a qualquer momento durante a subida ou configurar Auto-Saque.",
        "Se o multiplicador quebrar antes do saque, a aposta da rodada é encerrada.",
      ]}
      soundEnabled={prefs.soundEnabled}
      onToggleSound={prefs.toggleSound}
      reducedMotion={prefs.reducedMotion}
      onToggleReducedMotion={prefs.toggleReducedMotion}
      fallbackActive={prefs.fallbackActive}
      onToggleFallback={prefs.toggleFallback}
      outcomeText={outcomeText}
      outcomeTone={status === "cashed_out" ? "win" : status === "running" ? "active" : "neutral"}
      balanceBarSlot={
        <ArcadeBalanceBar
          balanceMinor={bankroll.balanceMinor}
          lastDeltaMinor={lastDeltaMinor}
          history={history}
          onRefill={bankroll.refill}
        />
      }
      winVfx={winVfx}
      stageSlot={crashStage}
      fallbackSlot={fallbackView}
      controlsSlot={controls}
    />
  );
}
