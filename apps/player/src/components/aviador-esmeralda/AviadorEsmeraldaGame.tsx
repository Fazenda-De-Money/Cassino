"use client";

import { ArrowLeft, LogIn, Plane, Settings, ShieldCheck, TrendingUp, Volume2, VolumeX, Wallet } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CrashBetPanel } from "@/components/crash/CrashBetPanel";
import { CrashGameCanvas, type CrashSceneStatus } from "@/components/crash/CrashGameCanvas";
import { CrashHistoryBar } from "@/components/crash/CrashHistoryBar";
import { CrashSoundController } from "@/components/crash/CrashSoundController";
import { CrashWinPopups } from "@/components/crash/CrashWinPopups";
import { ProvablyFairModal } from "@/components/crash/ProvablyFairModal";
import { formatMultiplierX100 } from "@/lib/aviador/flight-math";
import { useAviadorGame } from "@/lib/aviador/use-aviador-game";
import { formatFcredMinor } from "@/lib/format/fcred";
import { useGameReturnHref } from "@/lib/navigation/use-game-return";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";

const GAME_PATH = "/jogos/aviador-esmeralda";

function Splash({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-8 text-center">
      <picture>
        <source
          type="image/webp"
          srcSet="/art/catalog/aviador-esmeralda/240.webp 240w, /art/catalog/aviador-esmeralda/480.webp 480w, /art/catalog/aviador-esmeralda/768.webp 768w"
          sizes="260px"
        />
        <img
          src="/art/catalog/aviador-esmeralda/480.webp"
          alt="Capa do Aviador Nobre: avião grafite e bronze sobre nuvens noturnas"
          width={240}
          height={300}
          className="h-auto w-48 rounded-2xl border border-[#34383E] shadow-2xl"
        />
      </picture>
      <p className="text-base font-extrabold text-[#E4B779]">{title}</p>
      {children}
    </div>
  );
}

export function AviadorEsmeraldaGame() {
  const returnHref = useGameReturnHref();
  const prefs = useDemoPreferences();
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dismissedRoundId, setDismissedRoundId] = useState<string | null>(null);
  const [liveX100, setLiveX100] = useState(100);

  const soundRef = useRef<CrashSoundController | null>(null);
  const getSound = useCallback(() => {
    if (!soundRef.current) soundRef.current = new CrashSoundController();
    return soundRef.current;
  }, []);

  useEffect(() => {
    getSound().setMuted(!soundEnabled);
  }, [getSound, soundEnabled]);

  useEffect(() => {
    return () => {
      soundRef.current?.stopEngine();
    };
  }, []);

  const audioHooks = useMemo(
    () => ({
      onTakeoff: () => getSound().playTakeoff(),
      onCashout: (x100: number) => getSound().playCashout(x100),
      onCrash: () => getSound().playCrash(),
    }),
    [getSound],
  );

  const game = useAviadorGame(audioHooks);
  const onPitch = useCallback((ratio: number) => getSound().updatePitch(ratio), [getSound]);

  const { round, phase } = game;
  const liveRound = round && round.state === "IN_FLIGHT" ? round : null;

  let status: CrashSceneStatus = "idle";
  if (liveRound) {
    status = "flying";
  } else if (round) {
    status = round.cashoutX100 !== null ? "cashed" : "crashed";
  }

  const ready = game.connection.status === "ready";
  const walletOk = game.wallet.status === "ok";
  const busy = phase === "placing" || phase === "cashing";
  const inFlight = phase === "flying" || phase === "cashing";
  const activeStakeMinor = liveRound ? liveRound.stakeMinor : game.stakeMinor;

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

  const canBet = ready && walletOk && !busy && !inFlight;
  const onMain = () => {
    if (phase === "flying") {
      void game.cashOut();
    } else {
      setLiveX100(100);
      setDismissedRoundId(null);
      void game.placeBet();
    }
  };

  const balanceText =
    game.wallet.status === "ok"
      ? formatFcredMinor(game.wallet.availableMinor)
      : game.wallet.status === "loading"
        ? "…"
        : "—";

  const limits =
    game.connection.status === "ready"
      ? game.connection.state.limits
      : {
          minStakeMinor: 100,
          maxStakeMinor: 100_000,
          minCashoutX100: 101,
          maxCashoutX100: 100_000,
        };

  const showPopupRound =
    round && round.state === "SETTLED" && dismissedRoundId !== round.roundId ? round : null;

  return (
    <main
      id="aviador-esmeralda"
      data-testid="aviador-game"
      className="flex min-h-dvh w-full flex-col overflow-x-hidden bg-[#121212] text-[#F2EDE7]"
    >
      {/* Header compacto (Desktop + Mobile) */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-[#34383E] bg-[#1C1E21]/95 px-3 sm:px-5">
        <Link
          href={returnHref}
          aria-label="Voltar"
          data-testid="aviador-back"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#34383E] bg-[#25282C] px-3 text-xs font-bold text-[#F2EDE7] transition hover:border-[#B88245]"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4 text-[#E4B779]" />
          <span className="hidden sm:inline">Voltar ao catálogo</span>
        </Link>

        <div className="flex items-center gap-2">
          <span className="text-sm font-black italic tracking-tight text-[#F2EDE7]">
            Nobre<span className="text-[#E4B779]">Bet</span>
          </span>
          <span className="h-3.5 w-px bg-[#34383E]" aria-hidden="true" />
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#B8B8B8]">
            Aviador
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label={soundEnabled ? "Silenciar som" : "Ativar som"}
            onClick={() => setSoundEnabled((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#34383E] bg-[#25282C] text-[#B8B8B8] transition hover:border-[#B88245] hover:text-[#F2EDE7]"
          >
            {soundEnabled ? (
              <Volume2 aria-hidden="true" className="h-4 w-4 text-[#E4B779]" />
            ) : (
              <VolumeX aria-hidden="true" className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            aria-label="Ajustes, regras e justiça comprovável"
            aria-haspopup="dialog"
            onClick={() => setSettingsOpen(true)}
            data-testid="aviador-settings-btn"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#34383E] bg-[#25282C] text-[#B8B8B8] transition hover:border-[#B88245] hover:text-[#F2EDE7]"
          >
            <Settings aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      </header>

      <h1 className="sr-only">Aviador Nobre</h1>

      {/* Anúncio acessível de estado */}
      <div className="sr-only" aria-live="polite" data-testid="aviador-announcement">
        {game.announcement}
      </div>

      {game.connection.status === "loading" ? <Splash title="Conectando ao Game Engine…" /> : null}

      {game.connection.status === "unauthenticated" ? (
        <Splash title="Entre na sua conta para jogar">
          <p className="max-w-xs text-sm text-[#B8B8B8]">
            As apostas usam créditos fictícios FCRED na carteira do Financial Core e sorteio no Game Engine, ou você
            pode abrir a demonstração imediata agora.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href={`/login?next=${encodeURIComponent(GAME_PATH)}`}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E4B779] bg-[#B88245] px-5 py-2.5 text-sm font-bold text-[#121212]"
            >
              <LogIn aria-hidden="true" className="h-4 w-4" />
              Entrar
            </Link>
            <button
              type="button"
              onClick={game.enterDemoMode}
              className="inline-flex items-center gap-2 rounded-xl border border-[#34383E] bg-[#25282C] px-5 py-2.5 text-sm font-bold text-[#F2EDE7] hover:border-[#B88245]"
            >
              <Plane aria-hidden="true" className="h-4 w-4 text-[#E4B779]" />
              Jogar demonstração
            </button>
          </div>
        </Splash>
      ) : null}

      {game.connection.status === "unavailable" ? (
        <Splash title="Aviador indisponível no momento">
          <p className="max-w-xs text-sm text-[#B8B8B8]" data-testid="aviador-unavailable">
            {game.connection.message}
          </p>
        </Splash>
      ) : null}

      {ready ? (
        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-2.5 p-2.5 sm:p-4 lg:grid lg:grid-cols-[340px_1fr] lg:items-stretch lg:gap-4">
          {/* Coluna do gráfico (no mobile aparece primeiro; no desktop fica à direita) */}
          <div className="flex min-h-0 flex-1 flex-col gap-2 lg:order-2">
            <CrashHistoryBar history={game.history} />

            <div className="relative flex flex-1 min-h-[270px] sm:min-h-[360px]">
              <CrashGameCanvas
                status={status}
                liveRound={liveRound}
                resolvedRound={round}
                serverElapsedMs={game.serverElapsedMs}
                plaqueLabel={plaqueLabel}
                reducedMotion={prefs.reducedMotion}
                onPitch={onPitch}
                onLiveMultiplier={setLiveX100}
              />
              <CrashWinPopups
                round={showPopupRound}
                onDismiss={() => setDismissedRoundId(round?.roundId ?? null)}
              />
            </div>
          </div>

          {/* Coluna de controles (no mobile fica embaixo; no desktop fica à esquerda) */}
          <div className="flex shrink-0 flex-col justify-start gap-2.5 lg:order-1">
            {/* HUD Saldo & Aposta Atual */}
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-[#34383E] bg-[#1C1E21] px-3 py-2">
                <Wallet aria-hidden="true" className="h-4 w-4 shrink-0 text-[#E4B779]" />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#B8B8B8]">Saldo</div>
                  <div
                    className="truncate text-xs font-extrabold tabular-nums text-[#F2EDE7]"
                    data-testid="aviador-balance"
                  >
                    {balanceText}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-[#34383E] bg-[#1C1E21] px-3 py-2">
                <TrendingUp aria-hidden="true" className="h-4 w-4 shrink-0 text-[#E4B779]" />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#B8B8B8]">
                    Aposta Atual
                  </div>
                  <div
                    className="truncate text-xs font-extrabold tabular-nums text-[#F2EDE7]"
                    data-testid="aviador-current-stake"
                  >
                    {formatFcredMinor(activeStakeMinor)}
                  </div>
                </div>
              </div>
            </div>

            {game.error ? (
              <div
                role="alert"
                data-testid="aviador-error"
                className="rounded-xl border border-[#F43F5E]/50 bg-[#F43F5E]/12 px-3 py-2 text-xs font-semibold text-[#FDA4AF]"
              >
                {game.error}
              </div>
            ) : null}

            <CrashBetPanel
              phase={phase}
              mode={game.mode}
              stakeMinor={game.stakeMinor}
              autoTargetX100={game.autoTargetX100}
              liveX100={liveX100}
              activeStakeMinor={activeStakeMinor}
              minStakeMinor={limits.minStakeMinor}
              maxStakeMinor={limits.maxStakeMinor}
              minCashoutX100={limits.minCashoutX100}
              maxCashoutX100={limits.maxCashoutX100}
              canBet={canBet}
              onModeChange={game.setMode}
              onStakeChange={game.setStakeMinor}
              onAutoTargetChange={game.setAutoTargetX100}
              onMainAction={onMain}
            />

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="hidden items-center justify-center gap-2 rounded-xl border border-[#34383E] bg-[#1C1E21] py-2 text-xs font-semibold text-[#B8B8B8] transition hover:border-[#B88245] hover:text-[#E4B779] lg:flex"
            >
              <ShieldCheck aria-hidden="true" className="h-4 w-4 text-[#E4B779]" />
              <span>Justiça comprovável (SHA-256)</span>
            </button>
          </div>
        </div>
      ) : null}

      <ProvablyFairModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        seed={game.seed}
        round={round}
        reveal={game.reveal}
        revealing={game.revealing}
        inFlight={inFlight}
        onRevealSeed={() => void game.revealSeed()}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((v) => !v)}
      />
    </main>
  );
}
