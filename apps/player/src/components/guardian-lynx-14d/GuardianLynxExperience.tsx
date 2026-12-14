"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowLeft,
  Info,
  Pause,
  Play,
  RefreshCw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NeutralResultOverlay } from "@/components/animation-lab-14d2/NeutralResultOverlay";
import { formatFcredMinor } from "@/components/poc-13d1/AnimatedFcredCounter";
import type { OriginalFortuneDemoSpec } from "@/lib/game-lab-13d2/fixture-provider";
import {
  AnimationController,
  SessionController,
  TextureManager,
} from "@/lib/game-lab-13d2/runtime-controllers";
import { LynxAudioEngine, readStoredAudioPrefs, type LynxAudioCueId } from "@/lib/guardian-lynx-14d/audio-engine";
import { useLynxSceneController } from "@/lib/guardian-lynx-14d/scene-controller";
import { LYNX_SYMBOLS, mapEventBookTo3x3Grid } from "@/lib/guardian-lynx-14d/symbols";
import { POC_INITIAL_CREDITS_MINOR } from "@/lib/poc-13d1/fixture-service";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";
import type { EventBookV1, RevealResultOp, SlotSymbol } from "@/lib/presentation/event-book-types";
import { getFixturesForModel } from "@/lib/presentation/fixtures";
import { detectWebGlSupport } from "@/lib/renderer/pixi-lifecycle";
import { GuardianLynxInfoModal } from "./GuardianLynxInfoModal";
import { GuardianLynxLabDrawer } from "./GuardianLynxLabDrawer";
import { GuardianLynxSvgStage } from "./GuardianLynxSvgStage";
import { useGameReturnHref } from "@/lib/navigation/use-game-return";

const LazyPixiCanvas = dynamic(
  () => import("./GuardianLynxPixiCanvas").then((m) => m.GuardianLynxPixiCanvas),
  { ssr: false, loading: () => <div className="h-full w-full bg-[#0b1411]" /> },
);

interface RoundState {
  readonly runNonce: number;
  readonly creditsBeforeMinor: number;
  readonly creditsAfterMinor: number;
  readonly demoDeltaMinor: number;
  readonly previousDeltaMinor: number;
  readonly book: EventBookV1;
}

export function GuardianLynxExperience({ spec }: { spec: OriginalFortuneDemoSpec }) {
  const returnHref = useGameReturnHref();
  const prefs = useDemoPreferences();
  const fixtures = useMemo(() => getFixturesForModel("slots_3x1"), []);
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [quickSpin, setQuickSpin] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [sessionId, setSessionId] = useState(`lab-13d2-${spec.slug}`);
  const [dataSource, setDataSource] = useState("LOCAL_GAME_LAB_FIXTURES_13D2");
  const [errorText, setErrorText] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [labOpen, setLabOpen] = useState(false);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [volume, setVolume] = useState(() => readStoredAudioPrefs().volume);

  const [round, setRound] = useState<RoundState>(() => ({
    runNonce: 0,
    creditsBeforeMinor: POC_INITIAL_CREDITS_MINOR,
    creditsAfterMinor: POC_INITIAL_CREDITS_MINOR,
    demoDeltaMinor: 0,
    previousDeltaMinor: 0,
    book: fixtures[0]!.book,
  }));

  const infoTriggerRef = useRef<HTMLButtonElement | null>(null);
  const labTriggerRef = useRef<HTMLButtonElement | null>(null);
  const overlayTriggerRef = useRef<HTMLButtonElement | null>(null);
  const audioRef = useRef<LynxAudioEngine | null>(null);

  useEffect(() => {
    const engine = new LynxAudioEngine({ muted: !prefs.soundEnabled, volume });
    audioRef.current = engine;
    return () => {
      engine.dispose();
      audioRef.current = null;
    };
    // Inicializa/descarta ciclo de vida único de áudio
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    audioRef.current?.setMuted(!prefs.soundEnabled);
  }, [prefs.soundEnabled]);

  const playLynxCue = useCallback(
    (cue: LynxAudioCueId) => {
      if (!prefs.soundEnabled) return;
      audioRef.current?.unlockAndPlayCue(cue);
    },
    [prefs.soundEnabled],
  );

  const sceneCtrl = useLynxSceneController({
    reducedMotion: prefs.reducedMotion,
    onCue: playLynxCue,
  });

  useEffect(() => {
    TextureManager.preload([
      "/art/games/guardian-lynx/backgrounds/temple-bg.webp",
      "/art/games/guardian-lynx/backgrounds/temple-mid.webp",
      "/art/games/guardian-lynx/backgrounds/temple-fg.webp",
      "/art/games/guardian-lynx/rig/torso_armor.webp",
      "/art/games/guardian-lynx/rig/head_base.webp",
      "/art/games/guardian-lynx/rig/arm_L.webp",
      "/art/games/guardian-lynx/rig/arm_R.webp",
      "/art/games/guardian-lynx/rig/cape_back.webp",
      "/art/games/guardian-lynx/rig/gold_overlay.webp",
      ...LYNX_SYMBOLS.map((s) => s.webpSrc),
    ]);
  }, []);

  useEffect(() => {
    let active = true;
    SessionController.fetchSession(spec.slug)
      .then((res) => {
        if (!active) return;
        setSessionId(res.session_id);
        setDataSource(res.data_source);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [spec.slug]);

  const controller = AnimationController.useSlots({
    book: round.book,
    reducedMotion: prefs.reducedMotion,
    soundEnabled: prefs.soundEnabled,
  });

  const startRef = useRef(controller.start);
  useEffect(() => {
    startRef.current = controller.start;
  }, [controller.start]);

  useEffect(() => {
    if (round.runNonce === 0) return;
    const raf = requestAnimationFrame(() => startRef.current());
    return () => cancelAnimationFrame(raf);
  }, [round.runNonce]);

  const vs = controller.state.visualState;
  const isBusy = isFetching || vs === "PREPARING" || vs === "PLAYING" || vs === "REVEALING";
  const isRevealed = vs === "REVEALING" || vs === "COMPLETED";

  useEffect(() => {
    if (vs === "COMPLETED" && round.runNonce > 0) {
      playLynxCue("character_gesture");
    }
  }, [vs, round.runNonce, playLynxCue]);

  const creditsMinor = isRevealed ? round.creditsAfterMinor : round.creditsBeforeMinor;
  const deltaMinor = isRevealed ? round.demoDeltaMinor : round.previousDeltaMinor;
  const revealOp = round.book.ops[2] as RevealResultOp;
  const payload = revealOp.payload as { symbols: readonly [SlotSymbol, SlotSymbol, SlotSymbol] };
  const won = round.book.authoritative_summary.won;

  const grid = useMemo(
    () => mapEventBookTo3x3Grid(payload.symbols, won, round.runNonce),
    [payload.symbols, won, round.runNonce],
  );

  const handleManualSpin = async () => {
    if (isBusy) return;
    setErrorText(null);
    setOverlayOpen(false);
    setIsFetching(true);
    playLynxCue("ambience_loop");
    playLynxCue("scene_enter");
    playLynxCue("cloth_move");
    try {
      const res = await SessionController.executeManualRound(spec.slug, scenarioIdx, creditsMinor);
      setRound((prev) => ({
        runNonce: prev.runNonce + 1,
        creditsBeforeMinor: res.credits_before_minor,
        creditsAfterMinor: res.credits_after_minor,
        demoDeltaMinor: res.demo_delta_minor,
        previousDeltaMinor: prev.runNonce > 0 && isRevealed ? prev.demoDeltaMinor : 0,
        book: res.event_book,
      }));
    } catch {
      setErrorText("Falha temporária na rodada local.");
    } finally {
      setIsFetching(false);
    }
  };

  const handleCycleScenario = () => {
    if (isBusy) return;
    playLynxCue("ui_click");
    const nextIdx = (scenarioIdx + 1) % fixtures.length;
    setScenarioIdx(nextIdx);
    const chosen = fixtures[nextIdx]!;
    setRound((prev) => ({ ...prev, runNonce: 0, book: chosen.book }));
    controller.reset();
  };

  const bannerText = errorText
    ? errorText
    : sceneCtrl.state.paused
      ? "Cena pausada manualmente"
      : isBusy
        ? "Apresentação em movimento"
        : vs === "COMPLETED"
          ? won
            ? `Resultado · +${formatFcredMinor(round.demoDeltaMinor)} FCRED`
            : "Rodada concluída · 0,00 FCRED"
          : "Guardião Lynx · Templo de Jade";

  const useSvg = prefs.fallbackActive || controller.state.fallbackActive;
  const webglReady = typeof window !== "undefined" && detectWebGlSupport() && !useSvg;

  return (
    <>
      <div
        id="game-lab-13d2-surface"
        data-testid="guardian-lynx-stage-root"
        data-phase={vs}
        className="relative flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#121212] text-[#F2EDE7] select-none"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden bg-cover bg-center opacity-30 blur-xl sm:block"
          style={{ backgroundImage: "url('/art/games/guardian-lynx/backgrounds/temple-bg.webp')" }}
        />

        <main className="relative h-full w-full overflow-hidden shadow-[0_0_60px_rgba(0,0,0,0.9)] sm:aspect-[9/19.5] sm:h-[min(100dvh,884px)] sm:w-auto sm:rounded-3xl sm:border sm:border-[#d9b56a]/55">
          {useSvg ? (
            <GuardianLynxSvgStage
              grid={grid}
              won={won}
              visualState={vs}
              expression={sceneCtrl.state.expression}
              pose={sceneCtrl.state.pose}
              goldenActive={sceneCtrl.state.goldenActive}
              reducedMotion={prefs.reducedMotion}
              accessibleText={revealOp.accessible_text}
            />
          ) : (
            <LazyPixiCanvas
              grid={grid}
              won={won}
              visualState={vs}
              progress={controller.state.progress}
              subscribeProgress={controller.subscribeProgress}
              reducedMotion={prefs.reducedMotion}
              quickSpin={quickSpin}
              paused={sceneCtrl.state.paused}
              expression={sceneCtrl.state.expression}
              pose={sceneCtrl.state.pose}
              goldenActive={sceneCtrl.state.goldenActive}
              scenePhase={sceneCtrl.state.phase}
              phaseProgress={sceneCtrl.state.phaseProgress}
              accessibleText={revealOp.accessible_text}
              onFallbackRequired={(reason) => controller.setFallback(true, reason)}
              onGpuStats={controller.reportGpuResources}
            />
          )}

          {/* Barra superior limpa: Voltar + Pausar + Laboratório V2 + Resumo */}
          <Link
            href={returnHref}
            aria-label="Voltar ao Catálogo"
            className="absolute top-2.5 left-2.5 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#B88245]/75 bg-[#1C1E21]/90 text-[#F2EDE7] shadow-lg backdrop-blur-sm hover:border-[#E4B779]"
          >
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
          </Link>

          <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5">
            <button
              type="button"
              data-testid="lynx-stage-pause-btn"
              aria-label={sceneCtrl.state.paused ? "Retomar animação" : "Pausar animação"}
              aria-pressed={sceneCtrl.state.paused}
              onClick={sceneCtrl.togglePause}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#34383E] bg-[#1C1E21]/90 text-[#F2EDE7] shadow-lg backdrop-blur-sm hover:border-[#B88245]"
            >
              {sceneCtrl.state.paused ? <Play aria-hidden="true" className="h-4 w-4 text-[#E4B779]" /> : <Pause aria-hidden="true" className="h-4 w-4" />}
            </button>

            <button
              ref={labTriggerRef}
              type="button"
              data-testid="lynx-lab-btn"
              aria-label="Lab V2 — Abrir expressões e poses"
              onClick={() => {
                playLynxCue("ui_click");
                setLabOpen(true);
              }}
              className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[#B88245]/75 bg-[#1C1E21]/90 px-3 text-xs font-bold text-[#E4B779] shadow-lg backdrop-blur-sm hover:border-[#E4B779]"
            >
              <SlidersHorizontal aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Lab V2</span>
            </button>

            <button
              ref={overlayTriggerRef}
              type="button"
              data-testid="lynx-summary-btn"
              aria-label="Abrir resumo neutro da rodada"
              onClick={() => {
                playLynxCue("ui_click");
                setOverlayOpen(true);
              }}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#B88245]/75 bg-[#1C1E21]/90 text-[#E4B779] shadow-lg backdrop-blur-sm hover:border-[#E4B779]"
            >
              <Sparkles aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>

          {/* Barra de estado sobre o pergaminho inferior */}
          <div
            role="status"
            aria-live="polite"
            data-testid="lab-outcome-bar"
            className="pointer-events-none absolute inset-x-[9%] top-[71.4%] z-10 flex h-[4.9%] items-center justify-center px-3 text-center"
          >
            <span className="truncate text-xs font-bold tracking-[0.02em] text-[#f5f7f4] sm:text-sm">
              {bannerText}
            </span>
          </div>

          {/* Plinto inferior Grafite & Bronze */}
          <footer className="absolute inset-x-0 bottom-0 z-20 flex h-[22.4%] flex-col justify-between bg-gradient-to-t from-[#121212] via-[#1C1E21]/94 to-transparent px-3 pb-3 pt-2 backdrop-blur-[1px]">
            <div className="flex items-center justify-between gap-2 rounded-full border border-[#34383E] bg-[#1C1E21]/95 px-3 py-1.5 text-[11px] shadow-inner">
              <div className="flex min-w-0 items-baseline gap-1">
                <span className="text-[10px] font-bold text-[#E4B779]">Créditos</span>
                <span data-testid="lab-credits-counter" className="font-mono font-extrabold tabular-nums text-[#F2EDE7]">
                  {formatFcredMinor(creditsMinor)}
                </span>
              </div>
              <span className="rounded-full border border-[#B88245]/50 bg-[#B88245]/20 px-2 py-0.5 text-[9.5px] font-extrabold tracking-wider text-[#E4B779]">
                DEMO FICTÍCIA
              </span>
              <div className="flex min-w-0 items-baseline gap-1">
                <span className="text-[10px] font-bold text-[#E4B779]">Var.</span>
                <span data-testid="lab-delta-counter" className="font-mono font-extrabold tabular-nums text-[#E4B779]">
                  {formatFcredMinor(deltaMinor, true)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-1.5 px-1">
              <button
                type="button"
                aria-label="Alternar ritmo rápido"
                aria-pressed={quickSpin}
                onClick={() => {
                  playLynxCue("ui_click");
                  setQuickSpin((v) => !v);
                }}
                className={`inline-flex h-11 w-11 items-center justify-center rounded-full border shadow ${
                  quickSpin
                    ? "border-[#E4B779] bg-[#B88245]/30 text-[#E4B779]"
                    : "border-[#34383E] bg-[#25282C] text-[#E4B779]"
                }`}
              >
                <Zap aria-hidden="true" className="h-4 w-4" />
              </button>

              <button
                type="button"
                aria-label={prefs.soundEnabled ? "Desativar som" : "Ativar som"}
                aria-pressed={prefs.soundEnabled}
                onClick={prefs.toggleSound}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#34383E] bg-[#25282C] text-[#E4B779] shadow"
              >
                {prefs.soundEnabled ? <Volume2 aria-hidden="true" className="h-4 w-4" /> : <VolumeX aria-hidden="true" className="h-4 w-4" />}
              </button>

              <button
                type="button"
                data-testid="lab-spin-btn"
                aria-label={isBusy ? "Cilindros em movimento" : "Girar"}
                disabled={isBusy}
                onClick={handleManualSpin}
                className="relative -mt-2 inline-flex h-[70px] w-[70px] shrink-0 items-center justify-center rounded-full border-[3px] border-[#E4B779] bg-[radial-gradient(circle_at_35%_30%,#E4B779_0%,#B88245_55%,#7A4A1E_100%)] text-[#121212] shadow-[0_0_24px_rgba(184,130,69,0.45)] transition-transform active:scale-95 disabled:opacity-65 sm:h-[76px] sm:w-[76px]"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 88 88"
                  className="pointer-events-none absolute -inset-2.5 h-[calc(100%+20px)] w-[calc(100%+20px)]"
                >
                  <polygon points="18,22 28,6 35,20" fill="#d9b56a" stroke="#f5e4c6" strokeWidth="1.3" />
                  <polygon points="70,22 60,6 53,20" fill="#d9b56a" stroke="#f5e4c6" strokeWidth="1.3" />
                  <path d="M36 74 Q44 82 52 74 L44 68 Z" fill="#d9b56a" stroke="#f5e4c6" strokeWidth="1.1" />
                </svg>
                <RotateCw
                  aria-hidden="true"
                  className={`relative z-10 h-7 w-7 stroke-[2.6] ${isBusy && !prefs.reducedMotion ? "animate-spin" : ""}`}
                />
              </button>

              <button
                type="button"
                data-testid="lab-scenario-btn"
                aria-label="Alternar rodada demonstrativa"
                disabled={isBusy}
                onClick={handleCycleScenario}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#2b483a] bg-[#11241d] text-[#d9b56a] shadow disabled:opacity-50"
              >
                <RefreshCw aria-hidden="true" className="h-4 w-4" />
              </button>

              <button
                ref={infoTriggerRef}
                type="button"
                data-testid="lynx-info-btn"
                aria-label="Abrir guia de símbolos e informações"
                onClick={() => {
                  playLynxCue("ui_click");
                  setInfoOpen(true);
                }}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#2b483a] bg-[#11241d] text-[#d9b56a] shadow"
              >
                <Info aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          </footer>
        </main>
      </div>

      <GuardianLynxLabDrawer
        open={labOpen}
        onClose={() => setLabOpen(false)}
        returnFocusRef={labTriggerRef}
        inertTargetId="game-lab-13d2-surface"
        scene={sceneCtrl.state}
        soundEnabled={prefs.soundEnabled}
        volume={volume}
        onSelectExpression={sceneCtrl.triggerExpression}
        onSelectPose={sceneCtrl.triggerPose}
        onToggleGolden={sceneCtrl.toggleGolden}
        onTogglePause={sceneCtrl.togglePause}
        onResetScene={sceneCtrl.cancel}
        onToggleSound={prefs.toggleSound}
        onChangeVolume={(v) => {
          setVolume(v);
          audioRef.current?.setVolume(v);
        }}
      />

      <GuardianLynxInfoModal
        open={infoOpen}
        onClose={() => setInfoOpen(false)}
        returnFocusRef={infoTriggerRef}
        inertTargetId="game-lab-13d2-surface"
        reducedMotion={prefs.reducedMotion}
        onToggleReducedMotion={prefs.toggleReducedMotion}
        fallbackActive={prefs.fallbackActive}
        onToggleFallback={prefs.toggleFallback}
        technicalInfo={{
          sessionId,
          dataSource,
          ruleLabel: round.book.authoritative_summary.label,
          combination: round.book.authoritative_summary.value,
          webglSupported: webglReady,
        }}
      />

      <NeutralResultOverlay
        open={overlayOpen}
        onClose={() => setOverlayOpen(false)}
        returnFocusRef={overlayTriggerRef}
        inertTargetId="game-lab-13d2-surface"
        title="Guardião Lynx · Templo de Jade"
        subtitle={round.book.authoritative_summary.label}
        valueMinor={round.demoDeltaMinor}
        reducedMotion={prefs.reducedMotion}
      />
    </>
  );
}
