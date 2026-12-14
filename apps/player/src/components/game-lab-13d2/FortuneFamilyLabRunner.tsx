"use client";

import { RefreshCw, RotateCw, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useModalAccessibility } from "@/components/layout/mobile/useModalAccessibility";
import type { LabSyntheticSessionResponse, OriginalFortuneDemoSpec } from "@/lib/game-lab-13d2/fixture-provider";
import {
  AnimationController,
  AudioController,
  SessionController,
  TextureManager,
} from "@/lib/game-lab-13d2/runtime-controllers";
import { POC_INITIAL_CREDITS_MINOR } from "@/lib/poc-13d1/fixture-service";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";
import type { EventBookV1, RevealResultOp, SlotSymbol } from "@/lib/presentation/event-book-types";
import { getFixturesForModel } from "@/lib/presentation/fixtures";
import {
  AccessibleResultDialog,
  MascotRenderer,
  NumericDisplay,
  ReelRenderer,
  ResponsiveStage,
  SceneCompositor,
} from "./ScenePrimitives";

interface RoundState {
  readonly runNonce: number;
  readonly creditsBeforeMinor: number;
  readonly creditsAfterMinor: number;
  readonly demoDeltaMinor: number;
  readonly previousDeltaMinor: number;
  readonly book: EventBookV1;
  readonly scenarioLabel: string;
}

export function FortuneFamilyLabRunner({ spec }: { spec: OriginalFortuneDemoSpec }) {
  const prefs = useDemoPreferences();
  const initialFixtures = useMemo(() => getFixturesForModel("slots_3x1"), []);

  const [sessionInfo, setSessionInfo] = useState<LabSyntheticSessionResponse | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [isFetching, setIsFetching] = useState(false);
  const [round, setRound] = useState<RoundState>(() => ({
    runNonce: 0,
    creditsBeforeMinor: POC_INITIAL_CREDITS_MINOR,
    creditsAfterMinor: POC_INITIAL_CREDITS_MINOR,
    demoDeltaMinor: 0,
    previousDeltaMinor: 0,
    book: initialFixtures[0]!.book,
    scenarioLabel: initialFixtures[0]!.label,
  }));

  const [infoOpen, setInfoOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  const infoTriggerRef = useRef<HTMLButtonElement | null>(null);
  const infoPanelRef = useRef<HTMLDivElement | null>(null);
  const infoCloseRef = useRef<HTMLButtonElement | null>(null);
  const dialogReturnRef = useRef<HTMLButtonElement | null>(null);

  useModalAccessibility({
    open: infoOpen,
    panelRef: infoPanelRef,
    initialFocusRef: infoCloseRef,
    returnFocusRef: infoTriggerRef,
    inertTargetId: "game-lab-13d2-surface",
    autoCloseMinWidthPx: 99999,
    onClose: () => setInfoOpen(false),
  });

  useEffect(() => {
    TextureManager.preload([spec.avifSrc, spec.webpSrc, spec.jpgSrc]);
  }, [spec.avifSrc, spec.webpSrc, spec.jpgSrc]);

  useEffect(() => {
    let active = true;
    SessionController.fetchSession(spec.slug)
      .then((data) => {
        if (active) setSessionInfo(data);
      })
      .catch(() => {
        if (active) setErrorText("Sessão local em modo backup.");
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

  const creditsMinor = isRevealed ? round.creditsAfterMinor : round.creditsBeforeMinor;
  const deltaMinor = isRevealed ? round.demoDeltaMinor : round.previousDeltaMinor;
  const revealOp = round.book.ops[2] as RevealResultOp;
  const highlightOp = round.book.ops[3];
  const payload = revealOp.payload as { symbols: readonly [SlotSymbol, SlotSymbol, SlotSymbol] };

  useEffect(() => {
    if (vs === "COMPLETED" && round.runNonce > 0) {
      AudioController.playCue("complete", prefs.soundEnabled);
    }
  }, [vs, round.runNonce, prefs.soundEnabled]);

  const handleManualSpin = async () => {
    if (isBusy) return;
    setErrorText(null);
    setDialogOpen(false);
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
        scenarioLabel: res.scenario_label,
      }));
    } catch {
      setErrorText("Falha ao consultar fixture sintética. Tente novamente.");
    } finally {
      setIsFetching(false);
    }
  };

  const handleCycleScenario = () => {
    if (isBusy) return;
    const nextIdx = (scenarioIdx + 1) % initialFixtures.length;
    setScenarioIdx(nextIdx);
    const chosen = initialFixtures[nextIdx]!;
    setRound((prev) => ({ ...prev, book: chosen.book, scenarioLabel: chosen.label }));
    controller.reset();
  };

  const outcomeLabel = errorText
    ? errorText
    : isBusy
      ? "Cilindros em movimento..."
      : vs === "COMPLETED"
        ? round.book.authoritative_summary.won
          ? `Condição atendida · ${round.book.authoritative_summary.multiplier_rational} · +${(round.demoDeltaMinor / 100).toFixed(2).replace(".", ",")} FCRED`
          : "Sem combinação · 0,00 FCRED"
        : "Pronto para acionamento manual";

  return (
    <>
      <ResponsiveStage
        surfaceId="game-lab-13d2-surface"
        title={spec.title}
        backHref="/mobile-shell-preview/game-lab-13d2"
        backLabel="Lab"
        soundEnabled={prefs.soundEnabled}
        onToggleSound={prefs.toggleSound}
        infoOpen={infoOpen}
        onOpenInfo={() => setInfoOpen(true)}
        infoTriggerRef={infoTriggerRef}
        footerSlot={
          <>
            <button
              type="button"
              data-testid="lab-scenario-btn"
              disabled={isBusy}
              onClick={handleCycleScenario}
              className="inline-flex min-h-12 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)] disabled:opacity-50"
            >
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Cenário {scenarioIdx + 1}/{initialFixtures.length}</span>
            </button>
            <button
              type="button"
              data-testid="lab-spin-btn"
              disabled={isBusy}
              onClick={handleManualSpin}
              className="inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-full border-2 border-[var(--accent-gold)] bg-[var(--primary)] px-6 text-base font-extrabold text-[var(--primary-foreground)] shadow hover:bg-[var(--primary-hover)] disabled:opacity-60"
            >
              <RotateCw aria-hidden="true" className={`h-5 w-5 ${isBusy && !prefs.reducedMotion ? "animate-spin" : ""}`} />
              <span>{isBusy ? "Girando..." : vs === "COMPLETED" ? "Girar Novamente" : "Girar"}</span>
            </button>
          </>
        }
      >
        <SceneCompositor
          mascotSlot={<MascotRenderer spec={spec} visualState={vs} scenarioLabel={round.scenarioLabel} reducedMotion={prefs.reducedMotion} />}
          stageSlot={
            <ReelRenderer
              symbols={payload.symbols}
              targets={highlightOp.targets}
              ruleId={highlightOp.rule_id}
              won={round.book.authoritative_summary.won}
              visualState={vs}
              progress={controller.state.progress}
              subscribeProgress={controller.subscribeProgress}
              reducedMotion={prefs.reducedMotion}
              accessibleText={revealOp.accessible_text}
              useFallback={prefs.fallbackActive || controller.state.fallbackActive}
              onFallbackRequired={(reason) => controller.setFallback(true, reason)}
              onGpuStats={controller.reportGpuResources}
            />
          }
          statusSlot={
            <div
              role="status"
              aria-live="polite"
              data-testid="lab-outcome-bar"
              className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-bold sm:text-sm ${
                vs === "COMPLETED" && round.book.authoritative_summary.won
                  ? "border-[var(--primary)]/60 bg-[#B88245]/20 text-[#F2EDE7]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]"
              }`}
            >
              <span className="min-w-0 flex-1">{outcomeLabel}</span>
              {vs === "COMPLETED" && (
                <button
                  ref={dialogReturnRef}
                  type="button"
                  data-testid="lab-open-summary-btn"
                  onClick={() => setDialogOpen(true)}
                  className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-[var(--accent-gold)]/60 bg-[#181e29] px-3 text-xs font-extrabold text-[#f7e2a8]"
                >
                  Resumo
                </button>
              )}
            </div>
          }
          countersSlot={
            <div className="flex w-full items-stretch gap-2">
              <NumericDisplay label="Créditos Fictícios" valueMinor={creditsMinor} reducedMotion={prefs.reducedMotion} testId="lab-credits-counter" />
              <NumericDisplay label="Última Variação" valueMinor={deltaMinor} reducedMotion={prefs.reducedMotion} signed testId="lab-delta-counter" />
            </div>
          }
        />
      </ResponsiveStage>

      <AccessibleResultDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        returnFocusRef={dialogReturnRef}
        inertTargetId="game-lab-13d2-surface"
        won={round.book.authoritative_summary.won}
        ruleLabel={round.book.authoritative_summary.label}
        combination={round.book.authoritative_summary.value}
        multiplierRational={round.book.authoritative_summary.multiplier_rational}
        demoDeltaMinor={round.demoDeltaMinor}
        creditsAfterMinor={round.creditsAfterMinor}
      />

      {infoOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInfoOpen(false);
          }}
        >
          <div ref={infoPanelRef} role="dialog" aria-modal="true" aria-labelledby="lab-info-title" data-testid="lab-info-modal" className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 text-[var(--foreground)] shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 id="lab-info-title" className="text-base font-extrabold">{spec.title}</h2>
                <p className="text-xs font-semibold text-[var(--accent-gold)]">{spec.structuralReference}</p>
              </div>
              <button ref={infoCloseRef} type="button" aria-label="Fechar diagnóstico" onClick={() => setInfoOpen(false)} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--popover)]">
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            <div className="mb-3 space-y-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-xs text-[var(--muted-foreground)]">
              <p><strong>Fonte:</strong> {sessionInfo?.data_source ?? "LOCAL_GAME_LAB_FIXTURES_13D2"}</p>
              <p><strong>Sessão:</strong> {sessionInfo?.session_id ?? `lab-13d2-${spec.slug}`}</p>
              <p><strong>Escopo:</strong> Sem apostas, sem ledger, créditos sintéticos FCRED.</p>
            </div>
            <ul className="mb-3 space-y-1 text-xs">
              {spec.rules.map((r) => (
                <li key={r} className="flex items-start gap-2">
                  <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--primary)]" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
            <div className="space-y-2">
              <button type="button" data-testid="lab-reduced-motion-toggle" aria-pressed={prefs.reducedMotion} onClick={prefs.toggleReducedMotion} className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-sm font-bold">
                <span>Movimento Reduzido</span>
                <span className="text-xs text-[var(--accent-gold)]">{prefs.reducedMotion ? "Ativo" : "Desligado"}</span>
              </button>
              <button type="button" data-testid="lab-fallback-toggle" aria-pressed={prefs.fallbackActive} onClick={prefs.toggleFallback} className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-sm font-bold">
                <span>Modo Acessível (SVG/Texto)</span>
                <span className="text-xs text-[var(--accent-gold)]">{prefs.fallbackActive ? "Ativo" : "Desligado"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
