"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Info, RefreshCw, RotateCw, Volume2, VolumeX, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatFcredMinor } from "@/components/poc-13d1/AnimatedFcredCounter";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";
import type { OriginalFortuneDemoSpec } from "@/lib/game-lab-13d2/fixture-provider";
import {
  AnimationController,
  AudioController,
  SessionController,
  TextureManager,
} from "@/lib/game-lab-13d2/runtime-controllers";
import { mapEventBookTo343Grid, OBSIDIAN_SYMBOLS } from "@/lib/obsidian-bull-13d3/symbols";
import { POC_INITIAL_CREDITS_MINOR } from "@/lib/poc-13d1/fixture-service";
import type { EventBookV1, RevealResultOp, SlotSymbol } from "@/lib/presentation/event-book-types";
import { getFixturesForModel } from "@/lib/presentation/fixtures";
import { detectWebGlSupport } from "@/lib/renderer/pixi-lifecycle";
import { useGameReturnHref } from "@/lib/navigation/use-game-return";
import { ObsidianBullInfoModal } from "./ObsidianBullInfoModal";
import { ObsidianBullSvgStage } from "./ObsidianBullSvgStage";

const LazyPixiCanvas = dynamic(
  () => import("./ObsidianBullPixiCanvas").then((m) => m.ObsidianBullPixiCanvas),
  { ssr: false, loading: () => <div className="h-full w-full bg-[#090f0c]" /> },
);

interface RoundState {
  readonly runNonce: number;
  readonly creditsBeforeMinor: number;
  readonly creditsAfterMinor: number;
  readonly demoDeltaMinor: number;
  readonly previousDeltaMinor: number;
  readonly book: EventBookV1;
}

export function ObsidianBullExperience({ spec }: { spec: OriginalFortuneDemoSpec }) {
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
      "/art/obsidian-bull-13d3/sanctuary-backdrop.webp",
      "/art/obsidian-bull-13d3/guardian-bull-idle.webp",
      "/art/obsidian-bull-13d3/guardian-bull-surge.webp",
      ...OBSIDIAN_SYMBOLS.map((s) => s.webpSrc),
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
      .catch(() => {
        // Mantém sessão local padrão caso offline
      });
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
      AudioController.playCue("complete", prefs.soundEnabled);
    }
  }, [vs, round.runNonce, prefs.soundEnabled]);

  const creditsMinor = isRevealed ? round.creditsAfterMinor : round.creditsBeforeMinor;
  const deltaMinor = isRevealed ? round.demoDeltaMinor : round.previousDeltaMinor;
  const revealOp = round.book.ops[2] as RevealResultOp;
  const payload = revealOp.payload as { symbols: readonly [SlotSymbol, SlotSymbol, SlotSymbol] };
  const won = round.book.authoritative_summary.won;

  const grid = useMemo(
    () => mapEventBookTo343Grid(payload.symbols, won, round.runNonce),
    [payload.symbols, won, round.runNonce],
  );

  const handleManualSpin = async () => {
    if (isBusy) return;
    setErrorText(null);
    setIsFetching(true);
    AudioController.playCue("spin", prefs.soundEnabled);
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
    const nextIdx = (scenarioIdx + 1) % fixtures.length;
    setScenarioIdx(nextIdx);
    const chosen = fixtures[nextIdx]!;
    setRound((prev) => ({ ...prev, runNonce: 0, book: chosen.book }));
    controller.reset();
  };

  const bannerText = errorText
    ? errorText
    : isBusy
      ? "Apresentação em movimento"
      : vs === "COMPLETED"
        ? won
          ? `Resultado · +${formatFcredMinor(round.demoDeltaMinor)} FCRED`
          : "Rodada concluída · 0,00 FCRED"
        : "Touro Obsidiana · Demo Fictícia";

  const useSvg = prefs.fallbackActive || controller.state.fallbackActive;
  const webglReady = typeof window !== "undefined" && detectWebGlSupport() && !useSvg;

  return (
    <>
      <div
        id="game-lab-13d2-surface"
        data-testid="obsidian-bull-stage-root"
        data-phase={vs}
        className="relative flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#060a08] text-[#fef3c7] select-none"
      >
        {/* Fundo atmosférico sutil para preenchimento elegante no desktop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden bg-cover bg-center opacity-25 blur-xl sm:block"
          style={{ backgroundImage: "url('/art/obsidian-bull-13d3/sanctuary-backdrop.webp')" }}
        />

        {/* Palco vertical 19.5:9 ocupando 100% no mobile e proporcional no desktop */}
        <main className="relative h-full w-full overflow-hidden shadow-[0_0_60px_rgba(0,0,0,0.9)] sm:aspect-[9/19.5] sm:h-[min(100dvh,884px)] sm:w-auto sm:rounded-3xl sm:border sm:border-[#b98c38]/55">
          {useSvg ? (
            <ObsidianBullSvgStage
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
              progress={controller.state.progress}
              subscribeProgress={controller.subscribeProgress}
              reducedMotion={prefs.reducedMotion}
              quickSpin={quickSpin}
              accessibleText={revealOp.accessible_text}
              onFallbackRequired={(reason) => controller.setFallback(true, reason)}
              onGpuStats={controller.reportGpuResources}
            />
          )}

          {/* Voltar discreto integrado ao canto superior */}
          <Link
            href={returnHref}
            aria-label="Voltar"
            className="absolute top-2.5 left-2.5 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#c5963e]/70 bg-[#0d1411]/80 text-[#fef3c7] shadow-lg backdrop-blur-sm hover:bg-[#192620]"
          >
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
          </Link>

          {/* Faixa limpa do mundo posicionada sobre o pergaminho esculpido */}
          <div
            role="status"
            aria-live="polite"
            data-testid="lab-outcome-bar"
            className="pointer-events-none absolute inset-x-[9.5%] top-[54.9%] z-10 flex h-[4.5%] items-center justify-center px-3 text-center"
          >
            <span className="truncate text-xs font-extrabold tracking-[0.02em] text-[#fef3c7] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] sm:text-sm">
              {bannerText}
            </span>
          </div>

          {/* Plinto inferior integrado: leitores FCRED + dock de acionamento */}
          <footer className="absolute inset-x-0 bottom-0 z-20 flex h-[16.4%] flex-col justify-between bg-gradient-to-t from-[#080c0a] via-[#0d1411]/92 to-[#0d1411]/55 px-3 pt-1.5 pb-2.5 backdrop-blur-[2px]">
            <div className="flex items-center justify-between gap-2 rounded-full border border-[#b98c38]/55 bg-[#0a0f0d]/90 px-3 py-1 text-[11px] shadow-inner">
              <div className="flex min-w-0 items-baseline gap-1">
                <span className="text-[10px] font-bold text-[#cbd5e1]">Créditos</span>
                <span data-testid="lab-credits-counter" className="font-mono font-extrabold tabular-nums text-[#fef3c7]">
                  {formatFcredMinor(creditsMinor)}
                </span>
              </div>
              <span className="rounded-full bg-[#123826] px-2 py-0.5 text-[9.5px] font-extrabold tracking-wider text-[#86efac]">
                DEMO FICTÍCIA
              </span>
              <div className="flex min-w-0 items-baseline gap-1">
                <span className="text-[10px] font-bold text-[#cbd5e1]">Var.</span>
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
                  quickSpin
                    ? "border-[#fde047] bg-[#194932] text-[#fde047]"
                    : "border-[#99712b]/70 bg-[#121916]/90 text-[#e7d6aa]"
                }`}
              >
                <Zap aria-hidden="true" className="h-4 w-4" />
              </button>

              <button
                type="button"
                aria-label={prefs.soundEnabled ? "Desativar som" : "Ativar som"}
                aria-pressed={prefs.soundEnabled}
                onClick={prefs.toggleSound}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#99712b]/70 bg-[#121916]/90 text-[#e7d6aa] shadow"
              >
                {prefs.soundEnabled ? <Volume2 aria-hidden="true" className="h-4 w-4" /> : <VolumeX aria-hidden="true" className="h-4 w-4" />}
              </button>

              <button
                type="button"
                data-testid="lab-spin-btn"
                aria-label={isBusy ? "Cilindros em movimento" : "Girar"}
                disabled={isBusy}
                onClick={handleManualSpin}
                className="relative -mt-3 inline-flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-full border-[3px] border-[#f3ca65] bg-[radial-gradient(circle_at_35%_30%,#34d399_0%,#15803d_55%,#064e3b_100%)] text-[#fefce8] shadow-[0_0_24px_rgba(34,197,94,0.45)] transition-transform active:scale-95 disabled:opacity-65 sm:h-[74px] sm:w-[74px]"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 88 88"
                  className="pointer-events-none absolute -inset-2.5 h-[calc(100%+20px)] w-[calc(100%+20px)]"
                >
                  <path
                    d="M14 34 C6 18, 12 6, 24 12 C20 20, 22 28, 28 32 Z M74 34 C82 18, 76 6, 64 12 C68 20, 66 28, 60 32 Z"
                    fill="#d9a63c"
                    stroke="#fef08a"
                    strokeWidth="1.5"
                  />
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
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#99712b]/70 bg-[#121916]/90 text-[#e7d6aa] shadow disabled:opacity-50"
              >
                <RefreshCw aria-hidden="true" className="h-4 w-4" />
              </button>

              <button
                ref={infoTriggerRef}
                type="button"
                data-testid="obsidian-info-btn"
                aria-label="Abrir guia de símbolos e informações"
                onClick={() => setInfoOpen(true)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#99712b]/70 bg-[#121916]/90 text-[#e7d6aa] shadow"
              >
                <Info aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          </footer>
        </main>
      </div>

      <ObsidianBullInfoModal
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
    </>
  );
}
