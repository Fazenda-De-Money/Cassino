"use client";

import { ArrowLeft, Hand, LogIn, Minus, Plane, Plus, RefreshCw, Settings, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AviadorRoundView } from "@/lib/aviador/contracts";
import {
  AVIADOR_MIN_CASHOUT_X100,
  formatMultiplierX100,
  multiplierX100At,
  payoutForX100,
  stepAutoTarget,
  stepStake,
} from "@/lib/aviador/flight-math";
import { useAviadorGame } from "@/lib/aviador/use-aviador-game";
import { cn } from "@/lib/cn";
import { formatFcredMinor } from "@/lib/format/fcred";
import { startBackgroundSafeLoop } from "@/lib/motion/background-safe-loop";
import { useGameReturnHref } from "@/lib/navigation/use-game-return";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";
import { AviadorScene, type SceneStatus } from "./AviadorScene";
import { AviadorSettingsSheet } from "./AviadorSettingsSheet";
import styles from "./AviadorEsmeralda.module.css";

const GAME_PATH = "/jogos/aviador-esmeralda";

interface LiveFrame {
  elapsedMs: number;
  x100: number;
}

/** Quadro do voo em andamento, no relógio do servidor; com movimento reduzido atualiza 4× por segundo. */
function useLiveFrame(
  liveRound: AviadorRoundView | null,
  serverElapsedMs: (view: AviadorRoundView) => number,
  reducedMotion: boolean,
  onPitch: (ratio: number) => void,
): LiveFrame {
  const [frame, setFrame] = useState<LiveFrame>({ elapsedMs: 0, x100: 100 });
  useEffect(() => {
    if (!liveRound) return;
    let lastPaint = Number.NEGATIVE_INFINITY;
    let lastPitch = Number.NEGATIVE_INFINITY;
    return startBackgroundSafeLoop((now) => {
      if (reducedMotion && now - lastPaint < 250) return true;
      lastPaint = now;
      const elapsedMs = Math.max(0, serverElapsedMs(liveRound));
      const x100 = multiplierX100At(elapsedMs, liveRound.growthPerMs);
      setFrame({ elapsedMs, x100 });
      if (now - lastPitch > 120) {
        lastPitch = now;
        onPitch(x100 / 100);
      }
      return true;
    });
  }, [liveRound, onPitch, reducedMotion, serverElapsedMs]);
  return frame;
}

function EmeraldCoin() {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
      <defs>
        <linearGradient id="avi-coin-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff0b5" />
          <stop offset="0.5" stopColor="#e5b54d" />
          <stop offset="1" stopColor="#8a5d1c" />
        </linearGradient>
        <linearGradient id="avi-coin-gem" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f5d8a8" />
          <stop offset="0.55" stopColor="#b88245" />
          <stop offset="1" stopColor="#7a4a1e" />
        </linearGradient>
      </defs>
      <circle cx="18" cy="18" r="16.5" fill="#1c1e21" stroke="url(#avi-coin-ring)" strokeWidth="3" />
      <path d="M12.5 12 H23.5 L28 17 L18 29 L8 17 Z" fill="url(#avi-coin-gem)" stroke="#f3cf73" strokeWidth="1.2" />
      <path d="M8 17 H28 M12.5 12 L15 17 L18 29 M23.5 12 L21 17 L18 29" stroke="rgba(255,255,255,0.45)" strokeWidth="0.8" fill="none" />
      <path d="M13.5 9.5 L14.6 6.8 L16.4 8.4 L18 6 L19.6 8.4 L21.4 6.8 L22.5 9.5 Z" fill="#f3cf73" />
    </svg>
  );
}

function DecorCrystal({ side }: { side: "left" | "right" }) {
  return (
    <svg
      className={styles.decorCrystal}
      style={side === "left" ? { left: -18 } : { right: -18, transform: "scaleX(-1)" }}
      viewBox="0 0 120 110"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`avi-decor-${side}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e4b779" />
          <stop offset="0.5" stopColor="#8c5d2a" />
          <stop offset="1" stopColor="#1c1e21" />
        </linearGradient>
      </defs>
      <path d="M18 110 L38 20 L58 110 Z" fill={`url(#avi-decor-${side})`} stroke="rgba(228,183,121,0.45)" />
      <path d="M48 110 L66 46 L84 110 Z" fill={`url(#avi-decor-${side})`} stroke="rgba(228,183,121,0.4)" />
      <path d="M0 110 L12 62 L26 110 Z" fill={`url(#avi-decor-${side})`} stroke="rgba(228,183,121,0.35)" />
      <path d="M38 20 L36 110 M66 46 L65 110" stroke="rgba(245,216,168,0.35)" />
    </svg>
  );
}

/** Valor FCRED com a unidade menor, para caber nas pílulas sem truncar o número. */
function FcredAmount({ minor }: { minor: number }) {
  const [amount] = formatFcredMinor(minor).split(" ");
  return (
    <>
      {amount}
      <span className={styles.unit}> FCRED</span>
    </>
  );
}

function Splash({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className={styles.splash}>
      <picture>
        <source
          type="image/webp"
          srcSet="/art/catalog/aviador-esmeralda/240.webp 240w, /art/catalog/aviador-esmeralda/480.webp 480w, /art/catalog/aviador-esmeralda/768.webp 768w"
          sizes="300px"
        />
        <img
          src="/art/catalog/aviador-esmeralda/480.webp"
          alt="Capa do Aviador Nobre: avião grafite e bronze sobre nuvens noturnas"
          width={768}
          height={960}
          className={styles.splashCover}
        />
      </picture>
      <p className="text-base font-bold text-[#fbe7a1]">{title}</p>
      {children}
    </div>
  );
}

export function AviadorEsmeraldaGame() {
  const returnHref = useGameReturnHref();
  const prefs = useDemoPreferences();
  const { getAudio } = prefs;
  const audioHooks = useMemo(
    () => ({
      onTakeoff: () => getAudio()?.playCrashStart(),
      onCashout: (x100: number) => {
        getAudio()?.stopContinuous();
        getAudio()?.playCashout(x100 >= 300);
      },
      onCrash: () => {
        getAudio()?.stopContinuous();
        getAudio()?.playCrashBoom();
      },
    }),
    [getAudio],
  );
  const game = useAviadorGame(audioHooks);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const onPitch = useCallback((ratio: number) => getAudio()?.updateCrashPitch(ratio), [getAudio]);

  const { round, phase } = game;
  const liveRound = round && round.state === "IN_FLIGHT" ? round : null;
  const live = useLiveFrame(liveRound, game.serverElapsedMs, prefs.reducedMotion, onPitch);

  const stopAudioRef = useRef(getAudio);
  useEffect(() => {
    stopAudioRef.current = getAudio;
  }, [getAudio]);
  useEffect(() => () => stopAudioRef.current()?.stopContinuous(), []);

  let status: SceneStatus = "idle";
  let curveEndMs = 0;
  let displayX100 = 100;
  if (liveRound) {
    status = "flying";
    curveEndMs = live.elapsedMs;
    displayX100 = live.x100;
  } else if (round) {
    const cashed = round.cashoutX100 !== null;
    status = cashed ? "cashed" : "crashed";
    curveEndMs = (cashed ? round.resolvedAtMs : round.crashAtMs) ?? round.elapsedMs;
    displayX100 = (cashed ? round.cashoutX100 : round.crashX100) ?? round.currentX100;
  }

  const ready = game.connection.status === "ready";
  const walletOk = game.wallet.status === "ok";
  const busy = phase === "placing" || phase === "cashing";
  const inFlight = phase === "flying" || phase === "cashing";
  const stakeForDisplay = liveRound ? liveRound.stakeMinor : game.stakeMinor;

  let plaqueLabel = "Pronto para decolar";
  if (status === "flying") {
    plaqueLabel =
      phase === "cashing"
        ? "Retirando…"
        : liveRound?.autoCashoutX100
          ? `Auto em ${formatMultiplierX100(liveRound.autoCashoutX100)}`
          : "Em voo";
  } else if (status === "cashed") {
    plaqueLabel = "Retirado";
  } else if (status === "crashed") {
    plaqueLabel = "Fim do voo";
  }

  let cashoutText = "Aguardando voo";
  let cashoutIdle = true;
  if (status === "flying" && liveRound) {
    cashoutText = `${formatFcredMinor(payoutForX100(liveRound.stakeMinor, displayX100))} (${formatMultiplierX100(displayX100)})`;
    cashoutIdle = false;
  } else if (status === "cashed" && round) {
    cashoutText = `${formatFcredMinor(round.payoutMinor)} (${formatMultiplierX100(round.cashoutX100 ?? 100)})`;
    cashoutIdle = false;
  } else if (status === "crashed") {
    cashoutText = "Sem retorno";
  } else if (game.mode === "auto") {
    cashoutText = `Alvo ${formatFcredMinor(payoutForX100(game.stakeMinor, game.autoTargetX100))}`;
  }

  const canCashOut = phase === "flying" && displayX100 >= AVIADOR_MIN_CASHOUT_X100;
  const canBet = ready && walletOk && !busy && !inFlight;
  let mainLabel = "Apostar";
  let mainSub = formatFcredMinor(game.stakeMinor);
  if (phase === "placing") {
    mainLabel = "Decolando";
    mainSub = "aguarde";
  } else if (phase === "flying") {
    mainLabel = "Retirar";
    mainSub = canCashOut ? formatFcredMinor(payoutForX100(stakeForDisplay, displayX100)) : "a partir de 1,01×";
  } else if (phase === "cashing") {
    mainLabel = "Retirando";
    mainSub = "aguarde";
  }

  const onMain = () => {
    if (phase === "flying") void game.cashOut();
    else void game.placeBet();
  };

  const balance =
    game.wallet.status === "ok" ? (
      <FcredAmount minor={game.wallet.availableMinor} />
    ) : game.wallet.status === "loading" ? (
      "…"
    ) : (
      "—"
    );

  return (
    <main className={cn(styles.page, prefs.reducedMotion && styles.reduced)} id="aviador-esmeralda" data-testid="aviador-game">
      <DecorCrystal side="left" />
      <DecorCrystal side="right" />
      <div className={styles.shell}>
        <header className={styles.header}>
          <Link href={returnHref} className={styles.circleBtn} aria-label="Voltar" data-testid="aviador-back">
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
          </Link>
          <div className={styles.logo}>
            <EmeraldCoin />
            <span className={styles.logoText}>
              <span className={styles.logoWord}>NOBRE</span>
              <span className={styles.logoBet}>BET</span>
            </span>
          </div>
          <button
            type="button"
            className={styles.circleBtn}
            aria-label="Ajustes, regras e justiça comprovável"
            aria-haspopup="dialog"
            onClick={() => setSettingsOpen(true)}
            data-testid="aviador-settings-btn"
          >
            <Settings aria-hidden="true" className="h-5 w-5" />
          </button>
        </header>

        <h1 className="sr-only">Aviador Nobre</h1>

        {game.connection.status === "loading" ? <Splash title="Conectando ao Game Engine…" /> : null}

        {game.connection.status === "unauthenticated" ? (
          <Splash title="Entre na sua conta para jogar">
            <p className="max-w-xs text-sm text-[rgba(242,237,231,0.8)]">
              As apostas usam sua carteira FCRED no Financial Core e o sorteio do Game Engine, ou você pode abrir a
              demonstração imediata agora.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <Link href={`/login?next=${encodeURIComponent(GAME_PATH)}`} className={cn(styles.sheetBtn, "px-5")}>
                <LogIn aria-hidden="true" className="h-4 w-4" />
                Entrar
              </Link>
              <button type="button" onClick={game.enterDemoMode} className={cn(styles.sheetBtn, "px-5")}>
                <Plane aria-hidden="true" className="h-4 w-4" />
                Jogar demonstração
              </button>
            </div>
          </Splash>
        ) : null}

        {game.connection.status === "unavailable" ? (
          <Splash title="Aviador indisponível no momento">
            <p className="max-w-xs text-sm text-[rgba(243,247,242,0.8)]" data-testid="aviador-unavailable">
              {game.connection.message}
            </p>
          </Splash>
        ) : null}

        {ready ? (
          <>
            <AviadorScene
              status={status}
              curveEndMs={curveEndMs}
              displayX100={displayX100}
              growthPerMs={round?.growthPerMs}
              parallaxMs={status === "flying" ? live.elapsedMs : 0}
              reducedMotion={prefs.reducedMotion}
              plaqueLabel={plaqueLabel}
            />

            <div className={styles.pills}>
              <div className={styles.pill}>
                <Wallet aria-hidden="true" className={cn(styles.pillIcon, "h-4 w-4")} />
                <span className={styles.pillText}>
                  <span className={styles.pillLabel}>Saldo</span>
                  <span className={styles.pillValue} data-testid="aviador-balance">
                    {balance}
                  </span>
                </span>
              </div>
              <div className={styles.pill}>
                <TrendingUp aria-hidden="true" className={cn(styles.pillIcon, "h-4 w-4")} />
                <span className={styles.pillText}>
                  <span className={styles.pillLabel}>Aposta Atual</span>
                  <span className={styles.pillValue} data-testid="aviador-current-stake">
                    <FcredAmount minor={stakeForDisplay} />
                  </span>
                </span>
              </div>
            </div>

            <section className={styles.panel} aria-label="Aposta e cash-out">
              <div className={styles.panelRow}>
                <span className={styles.panelLabel} id="aviador-stake-label">
                  Valor da Aposta
                </span>
                <div className={styles.stepper} role="group" aria-labelledby="aviador-stake-label">
                  <button
                    type="button"
                    className={styles.stakeBtn}
                    aria-label="Diminuir aposta"
                    disabled={inFlight || busy}
                    onClick={() => game.setStakeMinor((v) => stepStake(v, -1))}
                  >
                    <Minus aria-hidden="true" className="h-4 w-4" />
                  </button>
                  <output className={styles.stakeValue} aria-live="off" data-testid="aviador-stake">
                    {formatFcredMinor(game.stakeMinor)}
                  </output>
                  <button
                    type="button"
                    className={styles.stakeBtn}
                    aria-label="Aumentar aposta"
                    disabled={inFlight || busy}
                    onClick={() => game.setStakeMinor((v) => stepStake(v, 1))}
                  >
                    <Plus aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {game.mode === "auto" ? (
                <>
                  <div className={styles.divider} />
                  <div className={styles.panelRow}>
                    <span className={styles.panelLabel} id="aviador-auto-label">
                      Cash-out automático
                    </span>
                    <div className={styles.stepper} role="group" aria-labelledby="aviador-auto-label">
                      <button
                        type="button"
                        className={styles.stakeBtn}
                        aria-label="Diminuir alvo do cash-out automático"
                        disabled={inFlight || busy}
                        onClick={() => game.setAutoTargetX100((v) => stepAutoTarget(v, -1))}
                      >
                        <Minus aria-hidden="true" className="h-4 w-4" />
                      </button>
                      <output className={styles.stakeValue} data-testid="aviador-auto-target">
                        {formatMultiplierX100(game.autoTargetX100)}
                      </output>
                      <button
                        type="button"
                        className={styles.stakeBtn}
                        aria-label="Aumentar alvo do cash-out automático"
                        disabled={inFlight || busy}
                        onClick={() => game.setAutoTargetX100((v) => stepAutoTarget(v, 1))}
                      >
                        <Plus aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </>
              ) : null}

              <div className={styles.divider} />
              <div className={styles.panelRow}>
                <span className={styles.panelLabel}>Cash-out Atual</span>
                <span
                  className={cn(styles.cashoutPill, cashoutIdle && styles.cashoutPillIdle)}
                  data-testid="aviador-cashout-value"
                >
                  {cashoutText}
                </span>
              </div>
            </section>

            {game.wallet.status === "unprovisioned" ? (
              <p className={cn(styles.notice, styles.noticeInfo)} role="note">
                Sua carteira FCRED ainda não foi provisionada no Financial Core de laboratório. Peça o provisionamento e
                os créditos fictícios iniciais no back-office.
              </p>
            ) : null}
            {game.wallet.status === "unavailable" ? (
              <p className={cn(styles.notice, styles.noticeInfo)} role="note">
                {game.wallet.message}
              </p>
            ) : null}
            {game.error ? (
              <p className={styles.notice} role="alert" data-testid="aviador-error">
                {game.error}
              </p>
            ) : null}

            <div className={styles.controls}>
              <button
                type="button"
                className={cn(styles.modeBtn, game.mode === "manual" && styles.modeBtnActive)}
                aria-pressed={game.mode === "manual"}
                disabled={inFlight || busy}
                onClick={() => game.setMode("manual")}
              >
                <Hand aria-hidden="true" className="h-4 w-4" />
                Manual
              </button>
              <button
                type="button"
                className={cn(styles.betBtn, phase === "flying" && styles.betBtnCashout)}
                onClick={onMain}
                disabled={phase === "flying" ? !canCashOut : !canBet}
                data-testid="aviador-main-btn"
              >
                <Plane aria-hidden="true" className="h-6 w-6" />
                <span className={styles.betLabel}>{mainLabel}</span>
                <span className={styles.betSub}>{mainSub}</span>
              </button>
              <button
                type="button"
                className={cn(styles.modeBtn, game.mode === "auto" && styles.modeBtnActive)}
                aria-pressed={game.mode === "auto"}
                disabled={inFlight || busy}
                onClick={() => game.setMode("auto")}
              >
                <RefreshCw aria-hidden="true" className="h-4 w-4" />
                Auto
              </button>
            </div>
          </>
        ) : null}

        <p className={styles.footnote}>
          Créditos fictícios FCRED · sem dinheiro real · sorteio e relógio do voo no Game Engine
        </p>
      </div>

      <div className="sr-only" role="status" aria-live="polite" data-testid="aviador-announcement">
        {game.announcement}
      </div>

      <AviadorSettingsSheet
        open={settingsOpen}
        onClose={closeSettings}
        soundEnabled={prefs.soundEnabled}
        onToggleSound={prefs.toggleSound}
        reducedMotion={prefs.reducedMotion}
        onToggleReducedMotion={prefs.toggleReducedMotion}
        seed={game.seed}
        lastNonce={
          round && game.seed && round.fairness.serverSeedHash === game.seed.serverSeedHash ? round.fairness.nonce : null
        }
        reveal={game.reveal}
        revealing={game.revealing}
        canReveal={ready && !inFlight && !busy}
        onReveal={() => void game.revealSeed()}
        history={game.history}
      />
    </main>
  );
}
