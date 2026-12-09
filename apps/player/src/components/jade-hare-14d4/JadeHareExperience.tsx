"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Film, Info, RefreshCw, RotateCw, Volume2, VolumeX, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatedTabularNumber } from "@/components/animation-lab-14d2/NumericAnimationLab";
import { formatFcredMinor } from "@/components/poc-13d1/AnimatedFcredCounter";
import type { OriginalFortuneDemoSpec } from "@/lib/game-lab-13d2/fixture-provider";
import {
  AnimationController,
  SessionController,
  TextureManager,
} from "@/lib/game-lab-13d2/runtime-controllers";
import { JadeAudioSynth } from "@/lib/jade-hare-14d4/jade-audio-synth";
import { evaluateCinematicSequence14d51 } from "@/lib/jade-hare-14d4/rabbit-rig";
import type { JadeSceneId } from "@/lib/jade-hare-14d4/scene-director";
import { HARE_SYMBOLS, mapEventBookToHare343Grid } from "@/lib/jade-hare-14d4/symbols";
import { POC_INITIAL_CREDITS_MINOR } from "@/lib/poc-13d1/fixture-service";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";
import type { EventBookV1, RevealResultOp, SlotSymbol } from "@/lib/presentation/event-book-types";
import { getFixturesForModel } from "@/lib/presentation/fixtures";
import { detectWebGlSupport } from "@/lib/renderer/pixi-lifecycle";
import { useGameReturnHref } from "@/lib/navigation/use-game-return";
import { JadeHareInfoModal } from "./JadeHareInfoModal";
import { JadeHareSvgStage } from "./JadeHareSvgStage";

const LazyPixiCanvas = dynamic(
  () => import("./JadeHarePixiCanvas").then((m) => m.JadeHarePixiCanvas),
  { ssr: false, loading: () => <div className="h-full w-full bg-[#0f0c29]" /> },
);

const CINEMATIC_DURATION_MS = 3400;

interface RoundState {
  readonly runNonce: number;
  readonly creditsBeforeMinor: number;
  readonly creditsAfterMinor: number;
  readonly demoDeltaMinor: number;
  readonly previousDeltaMinor: number;
  readonly book: EventBookV1;
}

export function JadeHareExperience({ spec }: { spec: OriginalFortuneDemoSpec }) {
  const returnHref = useGameReturnHref();
  const prefs = useDemoPreferences();
  const fixtures = useMemo(() => getFixturesForModel("slots_3x1"), []);
  const [showSplash, setShowSplash] = useState(true);
  const [alternativeLayout, setAlternativeLayout] = useState(false);
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [quickSpin, setQuickSpin] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [sessionId, setSessionId] = useState(`lab-13d2-${spec.slug}`);
  const [dataSource, setDataSource] = useState("LOCAL_GAME_LAB_FIXTURES_13D2");
  const [errorText, setErrorText] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [audioVolume, setAudioVolume] = useState(0.45);
  const [cinematicProgress, setCinematicProgress] = useState<number | null>(null);
  const [round, setRound] = useState<RoundState>(() => ({
    runNonce: 0,
    creditsBeforeMinor: POC_INITIAL_CREDITS_MINOR,
    creditsAfterMinor: POC_INITIAL_CREDITS_MINOR,
    demoDeltaMinor: 0,
    previousDeltaMinor: 0,
    book: fixtures[0]!.book,
  }));

  const infoTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    TextureManager.preload([
      "/art/games/jade-hare/splash/hare-splash-hero.webp",
      "/art/games/jade-hare/backgrounds/hare-neon-pagoda.webp",
      "/art/games/jade-hare/character-rig/hare-head.webp",
      "/art/games/jade-hare/character-rig/hare-ear-left.webp",
      "/art/games/jade-hare/character-rig/hare-ear-right.webp",
      "/art/games/jade-hare/character-rig/hare-torso.webp",
      "/art/games/jade-hare/character-poses/hare-celebrate-gold.webp",
      "/art/games/jade-hare/character-poses/hare-foreground-leap.webp",
      ...HARE_SYMBOLS.map((s) => s.webpSrc),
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

  useEffect(() => {
    JadeAudioSynth.setVolume(audioVolume);
  }, [audioVolume]);

  useEffect(() => {
    if (cinematicProgress === null) return;
    if (prefs.reducedMotion) return;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / CINEMATIC_DURATION_MS);
      setCinematicProgress(t);
      if (t < 1) raf = requestAnimationFrame(step);
      else setCinematicProgress(null);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [cinematicProgress !== null, prefs.reducedMotion]); // eslint-disable-line react-hooks/exhaustive-deps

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
      JadeAudioSynth.playCategory("character", prefs.soundEnabled);
    }
  }, [vs, round.runNonce, prefs.soundEnabled]);

  const creditsMinor = isRevealed ? round.creditsAfterMinor : round.creditsBeforeMinor;
  const deltaMinor = isRevealed ? round.demoDeltaMinor : round.previousDeltaMinor;
  const revealOp = round.book.ops[2] as RevealResultOp;
  const payload = revealOp.payload as { symbols: readonly [SlotSymbol, SlotSymbol, SlotSymbol] };
  const won = round.book.authoritative_summary.won;

  const grid = useMemo(
    () => mapEventBookToHare343Grid(payload.symbols, won, round.runNonce, alternativeLayout),
    [payload.symbols, won, round.runNonce, alternativeLayout],
  );

  const sceneId: JadeSceneId = showSplash
    ? "SCENE_SPLASH"
    : infoOpen
      ? "SCENE_INFORMATION_OVERLAY"
      : cinematicProgress !== null
        ? "SCENE_TRANSFORMATION"
        : isBusy
          ? "SCENE_SYMBOL_MOVEMENT"
          : alternativeLayout
            ? "SCENE_ALTERNATIVE_LAYOUT"
            : "SCENE_MAIN_IDLE";

  const handleStartFromSplash = () => {
    JadeAudioSynth.playCategory("transition", prefs.soundEnabled);
    setShowSplash(false);
  };

  const handleManualSpin = async () => {
    if (isBusy) return;
    setErrorText(null);
    setCinematicProgress(null);
    setAlternativeLayout(false);
    setIsFetching(true);
    JadeAudioSynth.playCategory("movement", prefs.soundEnabled);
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

  const handleToggleScenario = () => {
    if (isBusy) return;
    JadeAudioSynth.playCategory("interface", prefs.soundEnabled);
    if (!alternativeLayout) {
      setAlternativeLayout(true);
      return;
    }
    setAlternativeLayout(false);
    const nextIdx = (scenarioIdx + 1) % fixtures.length;
    setScenarioIdx(nextIdx);
    setRound((prev) => ({ ...prev, runNonce: 0, book: fixtures[nextIdx]!.book }));
    controller.reset();
  };

  const handleTriggerCinematic14d51 = () => {
    if (isBusy) return;
    JadeAudioSynth.playCategory("cinematic", prefs.soundEnabled);
    if (prefs.reducedMotion) {
      setCinematicProgress((prev) => (prev === null ? 0.55 : null));
    } else {
      setCinematicProgress(0.01);
    }
  };

  const cinematicFrame = evaluateCinematicSequence14d51(cinematicProgress ?? 0);
  const bannerText = errorText
    ? errorText
    : cinematicProgress !== null
      ? "Sequência Integrada · Luz, Pose e Placa"
      : alternativeLayout
        ? "Modo Placas Numéricas Sintéticas (3-4-3)"
        : isBusy
          ? "Apresentação em movimento"
          : vs === "COMPLETED"
            ? won
              ? `Resultado · +${formatFcredMinor(round.demoDeltaMinor)} FCRED`
              : "Rodada concluída · 0,00 FCRED"
            : "Lebre de Jade · Demo Fictícia";

  const useSvg = prefs.fallbackActive || controller.state.fallbackActive;
  const webglReady = typeof window !== "undefined" && detectWebGlSupport() && !useSvg;

  return (
    <>
      <div
        id="game-lab-13d2-surface"
        data-testid="jade-hare-stage-root"
        data-phase={vs}
        data-scene={sceneId}
        className="relative flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#0a081c] text-[#fefce8] select-none"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden bg-cover bg-center opacity-28 blur-xl sm:block"
          style={{ backgroundImage: "url('/art/games/jade-hare/backgrounds/hare-neon-pagoda.webp')" }}
        />

        <main className="relative h-full w-full overflow-hidden shadow-[0_0_60px_rgba(0,0,0,0.9)] sm:aspect-[9/19.5] sm:h-[min(100dvh,884px)] sm:w-auto sm:rounded-3xl sm:border sm:border-[#f4cb58]/55">
          {showSplash ? (
            <section
              data-testid="jade-hare-splash"
              aria-label="Tela de Apresentação Lebre de Jade"
              className="relative flex h-full w-full flex-col justify-between p-5"
            >
              <picture className="pointer-events-none absolute inset-0 h-full w-full">
                <source type="image/webp" srcSet="/art/games/jade-hare/splash/hare-splash-hero.webp" />
                <img
                  src="/art/games/jade-hare/splash/hare-splash-hero.jpg"
                  alt="Lebre de Jade sobre hover-skate urbano"
                  width={720}
                  height={1280}
                  className="h-full w-full object-cover"
                />
              </picture>
              <div className="relative z-10 flex items-center justify-between">
                <Link
                  href={returnHref}
                  aria-label="Voltar"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#f4cb58]/75 bg-[#16194a]/85 text-[#fefce8]"
                >
                  <ArrowLeft aria-hidden="true" className="h-5 w-5" />
                </Link>
                <span className="rounded-full border border-[#34d399]/60 bg-[#0d2e1f]/90 px-3 py-1 text-[11px] font-extrabold text-[#a7f3d0]">
                  3-4-3 · DEMO FICTÍCIA
                </span>
              </div>
              <div className="relative z-10 mb-6 flex flex-col items-center gap-3 rounded-3xl border border-[#f4cb58]/75 bg-[#140e38]/88 p-4 text-center backdrop-blur-sm">
                <h1 className="text-2xl font-black tracking-tight text-[#fef08a]">Lebre de Jade</h1>
                <p className="text-xs font-medium text-[#e2e8f0]">
                  Grade escalonada 3-4-3 · 10 linhas · Animação de orelhas e sequência em cena
                </p>
                <button
                  type="button"
                  data-testid="hare-splash-start-btn"
                  onClick={handleStartFromSplash}
                  className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl border-2 border-[#fde047] bg-[linear-gradient(135deg,#10b981_0%,#047857_100%)] px-6 text-sm font-black tracking-wide text-[#fefce8] shadow-[0_0_24px_rgba(16,185,129,0.5)]"
                >
                  Iniciar Demonstração
                </button>
              </div>
            </section>
          ) : (
            <>
              {useSvg ? (
                <JadeHareSvgStage
                  grid={grid}
                  won={won}
                  visualState={vs}
                  reducedMotion={prefs.reducedMotion}
                  accessibleText={revealOp.accessible_text}
                />
              ) : (
                <LazyPixiCanvas
                  grid={grid}
                  won={won}
                  visualState={vs}
                  sceneId={sceneId}
                  progress={controller.state.progress}
                  subscribeProgress={controller.subscribeProgress}
                  cinematicProgress={cinematicProgress}
                  reducedMotion={prefs.reducedMotion}
                  quickSpin={quickSpin}
                  accessibleText={revealOp.accessible_text}
                  onFallbackRequired={(reason) => controller.setFallback(true, reason)}
                  onGpuStats={controller.reportGpuResources}
                />
              )}

              <Link
                href={returnHref}
                aria-label="Voltar"
                className="absolute top-2.5 left-2.5 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#f4cb58]/75 bg-[#16194a]/85 text-[#fefce8] shadow-lg"
              >
                <ArrowLeft aria-hidden="true" className="h-5 w-5" />
              </Link>

              <button
                type="button"
                data-testid="hare-cinematic-btn"
                aria-label="Executar sequência cinematográfica integrada"
                aria-pressed={cinematicProgress !== null}
                onClick={handleTriggerCinematic14d51}
                className={`absolute top-2.5 right-2.5 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full border shadow-lg ${
                  cinematicProgress !== null
                    ? "border-[#fde047] bg-[#047857] text-[#fef08a]"
                    : "border-[#f4cb58]/75 bg-[#16194a]/85 text-[#fde68a]"
                }`}
              >
                <Film aria-hidden="true" className="h-4 w-4" />
              </button>

              {/* Elemento Numérico Integrado em Cena 14D.5.1 (mantém os cilindros visíveis atrás — não oculta o palco) */}
              {cinematicProgress !== null ? (
                <div
                  data-testid="hare-cinematic-counter"
                  className="pointer-events-none absolute inset-x-8 top-[56%] z-20 flex flex-col items-center rounded-2xl border-2 border-[#fde047] bg-[#16194a]/85 px-4 py-2 text-center shadow-[0_0_28px_rgba(250,204,21,0.45)] backdrop-blur-xs"
                  style={{ opacity: Math.max(0.25, cinematicFrame.counterOpacity) }}
                >
                  <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#86efac]">
                    Demonstração Integrada
                  </span>
                  <AnimatedTabularNumber
                    valueMinor={45000}
                    durationMs={900}
                    reducedMotion={prefs.reducedMotion}
                    className="justify-center text-2xl font-black text-[#fef08a]"
                  />
                </div>
              ) : null}

              {/* Faixa limpa em cima do pergaminho 3-4-3 */}
              <div
                role="status"
                aria-live="polite"
                data-testid="lab-outcome-bar"
                className="pointer-events-none absolute inset-x-[12%] top-[70.8%] z-10 flex h-[4.6%] items-center justify-center px-3 text-center"
              >
                <span className="truncate text-xs font-extrabold text-[#fef3c7] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] sm:text-sm">
                  {bannerText}
                </span>
              </div>

              {/* Plinto inferior compacto sem vão vazio */}
              <footer className="absolute inset-x-0 bottom-0 z-20 flex h-[23.6%] flex-col justify-between bg-gradient-to-t from-[#3b0712] via-[#881337]/90 to-transparent px-3 pt-2 pb-3">
                <div className="flex items-center justify-between gap-2 rounded-full border border-[#f4cb58]/65 bg-[#1e0a24]/92 px-3 py-1.5 text-[11px] shadow-inner">
                  <div className="flex min-w-0 items-baseline gap-1">
                    <span className="text-[10px] font-bold text-[#fde68a]">Créditos</span>
                    <span data-testid="lab-credits-counter" className="font-mono font-extrabold tabular-nums text-[#fefce8]">
                      {formatFcredMinor(creditsMinor)}
                    </span>
                  </div>
                  <span className="rounded-full border border-[#34d399]/50 bg-[#0d3b26] px-2 py-0.5 text-[9.5px] font-extrabold tracking-wider text-[#a7f3d0]">
                    DEMO FICTÍCIA
                  </span>
                  <div className="flex min-w-0 items-baseline gap-1">
                    <span className="text-[10px] font-bold text-[#fde68a]">Var.</span>
                    <span data-testid="lab-delta-counter" className="font-mono font-extrabold tabular-nums text-[#fde047]">
                      {formatFcredMinor(deltaMinor, true)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-1.5 px-1">
                  <button
                    type="button"
                    aria-label="Alternar ritmo rápido"
                    aria-pressed={quickSpin}
                    onClick={() => setQuickSpin((v) => !v)}
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-full border shadow ${
                      quickSpin ? "border-[#fde047] bg-[#166534] text-[#fde047]" : "border-[#f4cb58]/75 bg-[#3b0712]/92 text-[#fde68a]"
                    }`}
                  >
                    <Zap aria-hidden="true" className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    aria-label={prefs.soundEnabled ? "Desativar som" : "Ativar som"}
                    aria-pressed={prefs.soundEnabled}
                    onClick={prefs.toggleSound}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#f4cb58]/75 bg-[#3b0712]/92 text-[#fde68a] shadow"
                  >
                    {prefs.soundEnabled ? <Volume2 aria-hidden="true" className="h-4 w-4" /> : <VolumeX aria-hidden="true" className="h-4 w-4" />}
                  </button>

                  <button
                    type="button"
                    data-testid="lab-spin-btn"
                    aria-label={isBusy ? "Cilindros em movimento" : "Girar"}
                    disabled={isBusy}
                    onClick={handleManualSpin}
                    className="relative -mt-2 inline-flex h-[70px] w-[70px] shrink-0 items-center justify-center rounded-full border-[3px] border-[#fef08a] bg-[radial-gradient(circle_at_35%_30%,#34d399_0%,#10b981_55%,#047857_100%)] text-[#fefce8] shadow-[0_0_24px_rgba(52,211,153,0.5)] transition-transform active:scale-95 disabled:opacity-65 sm:h-[76px] sm:w-[76px]"
                  >
                    {/* Orelhas ornamentais douradas ao redor do botão central da Lebre */}
                    <svg aria-hidden="true" viewBox="0 0 88 88" className="pointer-events-none absolute -inset-3 h-[calc(100%+24px)] w-[calc(100%+24px)]">
                      <ellipse cx="22" cy="14" rx="7" ry="15" transform="rotate(-24 22 14)" fill="#f4cb58" stroke="#fef08a" strokeWidth="1.4" />
                      <ellipse cx="66" cy="14" rx="7" ry="15" transform="rotate(24 66 14)" fill="#f4cb58" stroke="#fef08a" strokeWidth="1.4" />
                    </svg>
                    <RotateCw aria-hidden="true" className={`relative z-10 h-7 w-7 stroke-[2.6] ${isBusy && !prefs.reducedMotion ? "animate-spin" : ""}`} />
                  </button>

                  <button
                    type="button"
                    data-testid="lab-scenario-btn"
                    aria-label="Alternar layout e cenário"
                    disabled={isBusy}
                    onClick={handleToggleScenario}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#f4cb58]/75 bg-[#3b0712]/92 text-[#fde68a] shadow disabled:opacity-50"
                  >
                    <RefreshCw aria-hidden="true" className="h-4 w-4" />
                  </button>

                  <button
                    ref={infoTriggerRef}
                    type="button"
                    data-testid="hare-info-btn"
                    aria-label="Abrir guia de símbolos e informações"
                    onClick={() => setInfoOpen(true)}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#f4cb58]/75 bg-[#3b0712]/92 text-[#fde68a] shadow"
                  >
                    <Info aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              </footer>
            </>
          )}
        </main>
      </div>

      <JadeHareInfoModal
        open={infoOpen}
        onClose={() => setInfoOpen(false)}
        returnFocusRef={infoTriggerRef}
        inertTargetId="game-lab-13d2-surface"
        reducedMotion={prefs.reducedMotion}
        onToggleReducedMotion={prefs.toggleReducedMotion}
        fallbackActive={prefs.fallbackActive}
        onToggleFallback={prefs.toggleFallback}
        soundEnabled={prefs.soundEnabled}
        onToggleSound={prefs.toggleSound}
        audioVolume={audioVolume}
        onChangeVolume={setAudioVolume}
        technicalInfo={{
          sessionId,
          dataSource,
          ruleLabel: round.book.authoritative_summary.label,
          combination: round.book.authoritative_summary.value,
          webglSupported: webglReady,
        }}
      />
    </>
  );
}
