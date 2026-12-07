"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Info, RefreshCw, RotateCw, Sparkles, Volume2, VolumeX, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { NeutralResultOverlay } from "@/components/animation-lab-14d2/NeutralResultOverlay";
import { formatFcredMinor } from "@/components/poc-13d1/AnimatedFcredCounter";
import type { OriginalFortuneDemoSpec } from "@/lib/game-lab-13d2/fixture-provider";
import {
  AnimationController,
  AudioController,
  SessionController,
  TextureManager,
} from "@/lib/game-lab-13d2/runtime-controllers";
import { LYNX_SYMBOLS, mapEventBookTo3x3Grid } from "@/lib/guardian-lynx-14d/symbols";
import { POC_INITIAL_CREDITS_MINOR } from "@/lib/poc-13d1/fixture-service";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";
import type { EventBookV1, RevealResultOp, SlotSymbol } from "@/lib/presentation/event-book-types";
import { getFixturesForModel } from "@/lib/presentation/fixtures";
import { detectWebGlSupport } from "@/lib/renderer/pixi-lifecycle";
import { GuardianLynxInfoModal } from "./GuardianLynxInfoModal";
import { GuardianLynxSvgStage } from "./GuardianLynxSvgStage";

const LazyPixiCanvas = dynamic(
  () => import("./GuardianLynxPixiCanvas").then((m) => m.GuardianLynxPixiCanvas),
  { ssr: false, loading: () => <div className="h-full w-full bg-[#1e080c]" /> },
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
  const prefs = useDemoPreferences();
  const fixtures = useMemo(() => getFixturesForModel("slots_3x1"), []);
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [quickSpin, setQuickSpin] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [sessionId, setSessionId] = useState(`lab-13d2-${spec.slug}`);
  const [dataSource, setDataSource] = useState("LOCAL_GAME_LAB_FIXTURES_13D2");
  const [errorText, setErrorText] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [round, setRound] = useState<RoundState>(() => ({
    runNonce: 0,
    creditsBeforeMinor: POC_INITIAL_CREDITS_MINOR,
    creditsAfterMinor: POC_INITIAL_CREDITS_MINOR,
    demoDeltaMinor: 0,
    previousDeltaMinor: 0,
    book: fixtures[0]!.book,
  }));

  const infoTriggerRef = useRef<HTMLButtonElement | null>(null);
  const overlayTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    TextureManager.preload([
      "/art/guardian-lynx-14d/lynx-temple-backdrop.webp",
      "/art/guardian-lynx-14d/rig/lynx-torso.webp",
      "/art/guardian-lynx-14d/rig/lynx-head.webp",
      "/art/guardian-lynx-14d/rig/lynx-arm-scroll.webp",
      "/art/guardian-lynx-14d/rig/lynx-arm-paw.webp",
      "/art/guardian-lynx-14d/rig/lynx-transformed-solar.webp",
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
      .catch(() => {
        // Mantém sessão local padrão offline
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
    () => mapEventBookTo3x3Grid(payload.symbols, won, round.runNonce),
    [payload.symbols, won, round.runNonce],
  );

  const handleManualSpin = async () => {
    if (isBusy) return;
    setErrorText(null);
    setOverlayOpen(false);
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
        : "Guardião Lince · Demo Fictícia";

  const useSvg = prefs.fallbackActive || controller.state.fallbackActive;
  const webglReady = typeof window !== "undefined" && detectWebGlSupport() && !useSvg;

  return (
    <>
      <div
        id="game-lab-13d2-surface"
        data-testid="guardian-lynx-stage-root"
        data-phase={vs}
        className="relative flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#140507] text-[#fefce8] select-none"
      >
        {/* Preenchimento atmosférico no desktop preservando o palco vertical 19.5:9 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden bg-cover bg-center opacity-28 blur-xl sm:block"
          style={{ backgroundImage: "url('/art/guardian-lynx-14d/lynx-temple-backdrop.webp')" }}
        />

        {/* Palco vertical 19.5:9 full-bleed no celular e enquadrado no desktop */}
        <main className="relative h-full w-full overflow-hidden shadow-[0_0_60px_rgba(0,0,0,0.9)] sm:aspect-[9/19.5] sm:h-[min(100dvh,884px)] sm:w-auto sm:rounded-3xl sm:border sm:border-[#e5b84b]/55">
          {useSvg ? (
            <GuardianLynxSvgStage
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

          {/* Voltar discreto no canto superior esquerdo */}
          <Link
            href="/mobile-shell-preview/game-lab-13d2"
            aria-label="Voltar ao Laboratório"
            className="absolute top-2.5 left-2.5 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#e5b84b]/75 bg-[#2a0a0f]/82 text-[#fefce8] shadow-lg backdrop-blur-sm hover:bg-[#421018]"
          >
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
          </Link>

          {/* Resumo Neutro discreto no canto superior direito */}
          <button
            ref={overlayTriggerRef}
            type="button"
            data-testid="lynx-summary-btn"
            aria-label="Abrir resumo neutro da rodada"
            onClick={() => setOverlayOpen(true)}
            className="absolute top-2.5 right-2.5 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#e5b84b]/75 bg-[#2a0a0f]/82 text-[#fde68a] shadow-lg backdrop-blur-sm hover:bg-[#421018]"
          >
            <Sparkles aria-hidden="true" className="h-4 w-4" />
          </button>

          {/* Faixa limpa posicionada exatamente sobre o pergaminho abaixo da grade 3×3 */}
          <div
            role="status"
            aria-live="polite"
            data-testid="lab-outcome-bar"
            className="pointer-events-none absolute inset-x-[9%] top-[71.4%] z-10 flex h-[4.9%] items-center justify-center px-3 text-center"
          >
            <span className="truncate text-xs font-extrabold tracking-[0.02em] text-[#fef3c7] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] sm:text-sm">
              {bannerText}
            </span>
          </div>

          {/* Plinto inferior carmim-ouro compacto eliminando espaços vazios com leitura FCRED */}
          <footer className="absolute inset-x-0 bottom-0 z-20 flex h-[22.4%] flex-col justify-between bg-gradient-to-t from-[#26060a] via-[#4a0e16]/88 to-transparent px-3 pb-3 pt-2 backdrop-blur-[1px]">
            <div className="flex items-center justify-between gap-2 rounded-full border border-[#e5b84b]/65 bg-[#20080c]/92 px-3 py-1.5 text-[11px] shadow-inner">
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
                  quickSpin
                    ? "border-[#fde047] bg-[#166534] text-[#fde047]"
                    : "border-[#b98932]/75 bg-[#310b11]/92 text-[#fde68a]"
                }`}
              >
                <Zap aria-hidden="true" className="h-4 w-4" />
              </button>

              <button
                type="button"
                aria-label={prefs.soundEnabled ? "Desativar som" : "Ativar som"}
                aria-pressed={prefs.soundEnabled}
                onClick={prefs.toggleSound}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#b98932]/75 bg-[#310b11]/92 text-[#fde68a] shadow"
              >
                {prefs.soundEnabled ? <Volume2 aria-hidden="true" className="h-4 w-4" /> : <VolumeX aria-hidden="true" className="h-4 w-4" />}
              </button>

              <button
                type="button"
                data-testid="lab-spin-btn"
                aria-label={isBusy ? "Cilindros em movimento" : "Girar"}
                disabled={isBusy}
                onClick={handleManualSpin}
                className="relative -mt-2 inline-flex h-[70px] w-[70px] shrink-0 items-center justify-center rounded-full border-[3px] border-[#f4cb66] bg-[radial-gradient(circle_at_35%_30%,#34d399_0%,#15803d_55%,#064e3b_100%)] text-[#fefce8] shadow-[0_0_24px_rgba(34,197,94,0.45)] transition-transform active:scale-95 disabled:opacity-65 sm:h-[76px] sm:w-[76px]"
              >
                {/* Coroa ornamental de orelhas de lince e pétalas de lótus (distinta do touro) */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 88 88"
                  className="pointer-events-none absolute -inset-2.5 h-[calc(100%+20px)] w-[calc(100%+20px)]"
                >
                  <polygon
                    points="18,22 28,6 35,20"
                    fill="#e5b84b"
                    stroke="#fef08a"
                    strokeWidth="1.4"
                  />
                  <polygon
                    points="70,22 60,6 53,20"
                    fill="#e5b84b"
                    stroke="#fef08a"
                    strokeWidth="1.4"
                  />
                  <path
                    d="M36 74 Q44 82 52 74 L44 68 Z"
                    fill="#e5b84b"
                    stroke="#fef08a"
                    strokeWidth="1.2"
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
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#b98932]/75 bg-[#310b11]/92 text-[#fde68a] shadow disabled:opacity-50"
              >
                <RefreshCw aria-hidden="true" className="h-4 w-4" />
              </button>

              <button
                ref={infoTriggerRef}
                type="button"
                data-testid="lynx-info-btn"
                aria-label="Abrir guia de símbolos e informações"
                onClick={() => setInfoOpen(true)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#b98932]/75 bg-[#310b11]/92 text-[#fde68a] shadow"
              >
                <Info aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          </footer>
        </main>
      </div>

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
        title="Guardião Lince Esmeralda"
        subtitle={round.book.authoritative_summary.label}
        valueMinor={round.demoDeltaMinor}
        reducedMotion={prefs.reducedMotion}
      />
    </>
  );
}
