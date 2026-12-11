"use client";

import { Rocket } from "lucide-react";
import { useState } from "react";
import {
  ArcadeBalanceBar,
  ArcadeStakeRow,
} from "@/components/portfolio-10d1/ArcadeBettingHud";
import { PortfolioGameShell } from "@/components/portfolio-10d1/PortfolioGameShell";
import { useSessionBankroll } from "@/lib/client/session-bankroll";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";

const X0 = 28;
const Y0 = 186;
const CRASH_ISOLATION_NOTICE =
  "Demonstração Crash isolada para revisão independente (AUDIT-A-CRIT-008). Utilize o modo Aviador conectado ao Game Engine.";

export function CrashVisualDemo() {
  const prefs = useDemoPreferences();
  const bankroll = useSessionBankroll();
  const [stakeMinor, setStakeMinor] = useState(1000);

  const displayFormatted = "1,00×";
  const outcomeText = CRASH_ISOLATION_NOTICE;

  const crashStage = (
    <div data-testid="crash-visual-stage" className="relative mx-auto w-full max-w-[440px] py-1">
      <svg viewBox="0 0 360 220" aria-label="Curva exponencial Crash Multiplicador" className="w-full select-none">
        <rect x="6" y="8" width="348" height="204" rx="14" fill="#0d131a" stroke="#24303c" strokeWidth="1.5" />
        {[66, 106, 146, 186].map((y) => (
          <line key={y} x1="28" y1={y} x2="332" y2={y} stroke="#1f2a35" strokeWidth="1" strokeDasharray="4 4" />
        ))}
        <line x1="28" y1="30" x2="28" y2="186" stroke="#2b3947" strokeWidth="1.5" />
        <line x1="28" y1="186" x2="332" y2="186" stroke="#2b3947" strokeWidth="1.5" />
        <circle cx={X0} cy={Y0} r={6} fill="#facc15" stroke="#0d131a" strokeWidth="2" />
        <text x="184" y="96" textAnchor="middle" fill="#f7f8fa" fontSize="36" fontWeight="900">
          {displayFormatted}
        </text>
        <text x="184" y="120" textAnchor="middle" fill="#f59e0b" fontSize="11.5" fontWeight="700">
          Demo isolada por segurança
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
      <p role="status" className="rounded-lg border border-amber-500/60 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-100">
        {CRASH_ISOLATION_NOTICE}
      </p>

      <ArcadeStakeRow
        stakeMinor={stakeMinor}
        balanceMinor={bankroll.balanceMinor}
        disabled={true}
        onChangeStake={(next) => {
          prefs.getAudio()?.playUiClick("chip");
          setStakeMinor(next);
        }}
      />

      <button
        type="button"
        disabled={true}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-zinc-800 px-4 text-sm font-black uppercase text-zinc-400 opacity-60"
      >
        <Rocket aria-hidden="true" className="h-4 w-4" />
        <span>Crash Demo Isolada ({formatFcredMinor(stakeMinor)})</span>
      </button>
    </div>
  );

  return (
    <PortfolioGameShell
      title="Crash Multiplicador"
      kindLabel="Demonstração Visual Isolada"
      rules={[
        "Demonstração local isolada para revisão independente de segurança.",
        "Para Crash autoritativo com estado e cashout exclusivamente server-side, utilize o modo Aviador.",
      ]}
      soundEnabled={prefs.soundEnabled}
      onToggleSound={prefs.toggleSound}
      reducedMotion={prefs.reducedMotion}
      onToggleReducedMotion={prefs.toggleReducedMotion}
      fallbackActive={prefs.fallbackActive}
      onToggleFallback={prefs.toggleFallback}
      outcomeText={outcomeText}
      outcomeTone="neutral"
      balanceBarSlot={
        <ArcadeBalanceBar
          balanceMinor={bankroll.balanceMinor}
          lastDeltaMinor={null}
          history={[]}
          onRefill={bankroll.refill}
        />
      }
      winVfx={{ triggerKey: null, payoutMinor: 0, multiplierRatio: 1 }}
      stageSlot={crashStage}
      fallbackSlot={fallbackView}
      controlsSlot={controls}
    />
  );
}
