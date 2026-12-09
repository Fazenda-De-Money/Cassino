"use client";

import { Disc } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  ArcadeBalanceBar,
  ArcadeStakeRow,
  type ArcadeHistoryChip,
} from "@/components/portfolio-10d1/ArcadeBettingHud";
import { PortfolioGameShell } from "@/components/portfolio-10d1/PortfolioGameShell";
import { readCsrfToken } from "@/lib/client/api";
import { useSessionBankroll } from "@/lib/client/session-bankroll";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";
import { startBackgroundSafeLoop } from "@/lib/motion/background-safe-loop";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";

type WheelRiskProfile = "CLASSIC" | "GOLD" | "TURBO";

interface ClientWheelSeg {
  index: number;
  label: string;
  multX100: number;
  tier: "obsidian" | "emerald" | "gold";
}

const WHEEL_BOARDS: Record<WheelRiskProfile, readonly ClientWheelSeg[]> = {
  CLASSIC: [0, 120, 150, 0, 120, 200, 0, 120, 150, 300, 0, 0].map((mult, idx) => ({
    index: idx,
    label: mult === 0 ? "0×" : `${(mult / 100).toFixed(mult % 100 === 0 ? 0 : 1).replace(".", ",")}×`,
    multX100: mult,
    tier: mult >= 200 ? "gold" : mult > 0 ? "emerald" : "obsidian",
  })),
  GOLD: [0, 0, 150, 0, 200, 0, 150, 0, 250, 0, 400, 0].map((mult, idx) => ({
    index: idx,
    label: mult === 0 ? "0×" : `${(mult / 100).toFixed(mult % 100 === 0 ? 0 : 1).replace(".", ",")}×`,
    multX100: mult,
    tier: mult >= 250 ? "gold" : mult > 0 ? "emerald" : "obsidian",
  })),
  TURBO: [0, 0, 0, 250, 0, 0, 0, 300, 0, 0, 0, 600].map((mult, idx) => ({
    index: idx,
    label: mult === 0 ? "0×" : `${(mult / 100).toFixed(mult % 100 === 0 ? 0 : 1).replace(".", ",")}×`,
    multX100: mult,
    tier: mult >= 300 ? "gold" : mult > 0 ? "emerald" : "obsidian",
  })),
};

const WHEEL_RISK_LABELS: ReadonlyArray<{ id: WheelRiskProfile; label: string; max: string }> = [
  { id: "CLASSIC", label: "Clássico", max: "até 3×" },
  { id: "GOLD", label: "Ouro", max: "até 4×" },
  { id: "TURBO", label: "Turbo", max: "até 6×" },
];

const STEP_DEG = 360 / 12;

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 4);
}

function sectorPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const rad1 = ((startDeg - 90) * Math.PI) / 180;
  const rad2 = ((endDeg - 90) * Math.PI) / 180;
  const x1 = (cx + r * Math.cos(rad1)).toFixed(2);
  const y1 = (cy + r * Math.sin(rad1)).toFixed(2);
  const x2 = (cx + r * Math.cos(rad2)).toFixed(2);
  const y2 = (cy + r * Math.sin(rad2)).toFixed(2);
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`;
}

export function WheelVisualDemo() {
  const prefs = useDemoPreferences();
  const bankroll = useSessionBankroll();

  const [stakeMinor, setStakeMinor] = useState(1000);
  const [risk, setRisk] = useState<WheelRiskProfile>("CLASSIC");
  const [status, setStatus] = useState<"idle" | "spinning" | "won" | "lost">("idle");
  const [rotationDeg, setRotationDeg] = useState(0);
  const [lastLabel, setLastLabel] = useState("Pronto");
  const [lastPayoutMinor, setLastPayoutMinor] = useState(0);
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

  const segments = WHEEL_BOARDS[risk];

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
        body: JSON.stringify({ action: "wheel_spin", stakeMinor: stakeForRun, risk }),
      });
      const data = (await res.json()) as {
        roundId?: string;
        segmentIndex?: number;
        segmentLabel?: string;
        multiplierX100?: number;
        payoutMinor?: number;
        won?: boolean;
        error?: string;
      };
      if (!res.ok || !data.roundId || typeof data.segmentIndex !== "number") {
        bankroll.credit(stakeForRun);
        setErrorMsg(data.error ?? "Não foi possível girar a Roda.");
        return;
      }

      const roundId = data.roundId;
      const targetOffset = (360 - (data.segmentIndex * STEP_DEG + STEP_DEG / 2)) % 360;
      const baseTurns = Math.ceil(rotRef.current / 360) * 360 + 1800;
      const targetAngle = baseTurns + targetOffset;
      const pay = data.payoutMinor ?? 0;
      const multRatio = (data.multiplierX100 ?? 0) / 100;
      const segLabel = data.segmentLabel ?? "0×";
      const won = Boolean(data.won && pay > 0);

      const finishSpin = () => {
        if (won) {
          bankroll.credit(pay);
          prefs.getAudio()?.playWinFanfare(multRatio, "arcade");
          setWinVfx({ triggerKey: roundId, payoutMinor: pay, multiplierRatio: multRatio });
        } else {
          prefs.getAudio()?.playUiClick("select");
        }
        setStatus(won ? "won" : "lost");
        setLastLabel(segLabel);
        setLastPayoutMinor(pay);
        setLastDeltaMinor(pay - stakeForRun);
        setHistory((prev) => [{ id: roundId, label: segLabel, won }, ...prev.slice(0, 7)]);
      };

      if (prefs.reducedMotion) {
        rotRef.current = targetAngle;
        setRotationDeg(targetAngle);
        finishSpin();
        return;
      }

      const startAngle = rotRef.current;
      const startTs = performance.now();
      const duration = 2300;
      let lastSectorTick = Math.floor(startAngle / STEP_DEG);
      setStatus("spinning");

      stopLoopRef.current?.();
      stopLoopRef.current = startBackgroundSafeLoop((now) => {
        const t = Math.min(1, (now - startTs) / duration);
        const eased = easeOutQuart(t);
        const next = startAngle + (targetAngle - startAngle) * eased;
        rotRef.current = next;
        setRotationDeg(next);

        const sectorNow = Math.floor(next / STEP_DEG);
        if (sectorNow > lastSectorTick && t < 0.96) {
          lastSectorTick = sectorNow;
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

  const outcomeText =
    status === "spinning"
      ? "Girando a Roda Esmeralda..."
      : status === "won"
        ? `Setor ${lastLabel}: prêmio +${formatFcredMinor(lastPayoutMinor)}!`
        : status === "lost"
          ? `Setor ${lastLabel} · Sem retorno nesta rodada`
          : `Perfil ${risk} selecionado · 12 setores equiprováveis`;

  const wheelStage = (
    <div data-testid="wheel-visual-stage" className="relative mx-auto flex w-full max-w-[300px] flex-col items-center py-2">
      <div
        aria-hidden="true"
        className="z-10 -mb-2 h-0 w-0 border-x-[10px] border-t-[16px] border-x-transparent border-t-[#e5b54d] drop-shadow"
      />
      <svg
        viewBox="0 0 320 320"
        aria-label="Roda Esmeralda de 12 setores"
        className="h-[268px] w-[268px] select-none sm:h-[296px] sm:w-[296px]"
      >
        <defs>
          <linearGradient id="czWheelRim" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f7e2a8" />
            <stop offset="50%" stopColor="#e5b54d" />
            <stop offset="100%" stopColor="#8a6112" />
          </linearGradient>
        </defs>
        <circle cx="160" cy="160" r="154" fill="#131720" stroke="url(#czWheelRim)" strokeWidth="8" />
        <g style={{ transform: `rotate(${rotationDeg.toFixed(2)}deg)`, transformOrigin: "160px 160px" }}>
          {segments.map((seg) => {
            const a0 = seg.index * STEP_DEG;
            const a1 = a0 + STEP_DEG;
            const midRad = (((a0 + STEP_DEG / 2) - 90) * Math.PI) / 180;
            const tx = (160 + 104 * Math.cos(midRad)).toFixed(2);
            const ty = (160 + 104 * Math.sin(midRad)).toFixed(2);
            const fill =
              seg.tier === "gold" ? "#8b6318" : seg.tier === "emerald" ? "#0f6e3f" : "#1b212d";
            return (
              <g key={seg.index}>
                <path d={sectorPath(160, 160, 144, a0, a1)} fill={fill} stroke="#e5b54d" strokeWidth="1.2" />
                <text
                  x={tx}
                  y={ty}
                  fill="#f7f8fa"
                  fontSize="13.5"
                  fontWeight="800"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {seg.label}
                </text>
              </g>
            );
          })}
        </g>
        <circle cx="160" cy="160" r="46" fill="#131720" stroke="#e5b54d" strokeWidth="3" />
        <text x="160" y="156" textAnchor="middle" fill="#e5b54d" fontSize="11" fontWeight="800">
          RODA
        </text>
        <text x="160" y="174" textAnchor="middle" fill="#f7f8fa" fontSize="14" fontWeight="900">
          {status === "spinning" ? "..." : lastLabel}
        </text>
      </svg>
    </div>
  );

  const fallbackView = (
    <div data-testid="wheel-fallback" className="space-y-2 p-4 text-center">
      <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent-gold)]">Modo Acessível · Roda</p>
      <p className="text-2xl font-extrabold">{outcomeText}</p>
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

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid grid-cols-3 gap-1" role="group" aria-label="Perfil de risco da Roda">
          {WHEEL_RISK_LABELS.map((opt) => {
            const active = risk === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={status === "spinning" || busy}
                aria-pressed={active}
                onClick={() => {
                  prefs.getAudio()?.playUiClick("select");
                  setRisk(opt.id);
                }}
                className={`min-h-11 rounded-lg border px-2.5 text-center disabled:opacity-45 ${
                  active
                    ? "border-[#16b364] bg-[#12452b] text-[#ffffff]"
                    : "border-[#343c52] bg-[#161a26] text-[#cbd5e1]"
                }`}
              >
                <span className="block text-xs font-black">{opt.label}</span>
                <span className="block text-[10px] font-bold text-[var(--accent-gold)]">{opt.max}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={status === "spinning" || busy}
          onClick={() => void handleSpin()}
          className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#22e584] via-[#16b364] to-[#0f9150] px-4 text-sm font-black uppercase text-[#04180d] shadow-[0_6px_20px_-4px_rgba(22,179,100,0.55)] disabled:opacity-45"
        >
          <Disc aria-hidden="true" className="h-4 w-4" />
          <span>{status === "spinning" ? "Girando..." : `Girar ${formatFcredMinor(stakeMinor)}`}</span>
        </button>
      </div>
    </div>
  );

  return (
    <PortfolioGameShell
      title="Roda Esmeralda"
      kindLabel="Demonstração Visual Isolada"
      rules={[
        "12 setores equiprováveis sorteados via CSPRNG no servidor a cada giro.",
        "Três perfis de volatilidade (Clássico até 3×, Ouro até 4× e Turbo até 6×).",
        "O retorno líquido acompanha o multiplicador do setor onde o ponteiro parar.",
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
      stageSlot={wheelStage}
      fallbackSlot={fallbackView}
      controlsSlot={controls}
    />
  );
}
