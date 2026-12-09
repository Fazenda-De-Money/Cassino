"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Info, Moon, RefreshCw, RotateCw, Volume2, VolumeX, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useModalAccessibility } from "@/components/layout/mobile/useModalAccessibility";
import { EmeraldSlotsSvg } from "@/components/presentation-05d/models/EmeraldSlotsSvg";
import {
  POC_INITIAL_CREDITS_MINOR,
  type PocDemoRoundResponse,
  type PocSyntheticSessionResponse,
} from "@/lib/poc-13d1/fixture-service";
import { readCsrfToken } from "@/lib/client/api";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";
import { createStageAdapterPair } from "@/lib/presentation/adapters";
import type { EventBookV1, RevealResultOp, SlotSymbol } from "@/lib/presentation/event-book-types";
import { getFixturesForModel } from "@/lib/presentation/fixtures";
import { usePresentationController } from "@/lib/presentation/use-presentation-controller";
import { useUiStore } from "@/stores/ui-store";
import { AnimatedFcredCounter } from "./AnimatedFcredCounter";
import { EmeraldLynxMascot } from "./EmeraldLynxMascot";
import { NeutralResultOverlay } from "./NeutralResultOverlay";

const LazySlotsStage = dynamic(
  () => import("@/components/presentation-05d/models/EmeraldSlotsStage").then((m) => m.EmeraldSlotsStage),
  { ssr: false, loading: () => <div className="h-[190px] animate-pulse rounded-xl bg-[var(--surface)]" /> },
);

interface RoundTracking {
  readonly runNonce: number;
  readonly creditsBeforeMinor: number;
  readonly creditsAfterMinor: number;
  readonly demoDeltaMinor: number;
  readonly previousDeltaMinor: number;
  readonly book: EventBookV1;
  readonly scenarioLabel: string;
}

export function EmeraldSlotsPocWorkspace() {
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const prefs = useDemoPreferences();
  const [adapters] = useState(() => createStageAdapterPair("slots_3x1"));
  const initialFixtures = useMemo(() => getFixturesForModel("slots_3x1"), []);

  const [sessionInfo, setSessionInfo] = useState<PocSyntheticSessionResponse | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [isFetchingRound, setIsFetchingRound] = useState(false);
  const [round, setRound] = useState<RoundTracking>(() => ({
    runNonce: 0,
    creditsBeforeMinor: POC_INITIAL_CREDITS_MINOR,
    creditsAfterMinor: POC_INITIAL_CREDITS_MINOR,
    demoDeltaMinor: 0,
    previousDeltaMinor: 0,
    book: initialFixtures[0]!.book,
    scenarioLabel: initialFixtures[0]!.label,
  }));

  const [infoOpen, setInfoOpen] = useState(false);
  const [overlayOpen, setOverlayOpen] = useState(false);

  const infoTriggerRef = useRef<HTMLButtonElement | null>(null);
  const infoPanelRef = useRef<HTMLDivElement | null>(null);
  const infoCloseRef = useRef<HTMLButtonElement | null>(null);
  const overlayReturnRef = useRef<HTMLButtonElement | null>(null);

  useModalAccessibility({
    open: infoOpen,
    panelRef: infoPanelRef,
    initialFocusRef: infoCloseRef,
    returnFocusRef: infoTriggerRef,
    inertTargetId: "poc-13d1-surface",
    autoCloseMinWidthPx: 99999,
    onClose: () => setInfoOpen(false),
  });

  useEffect(() => {
    let active = true;
    fetch("/api/poc-13d1/session", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<PocSyntheticSessionResponse>;
      })
      .then((data) => {
        if (active) setSessionInfo(data);
      })
      .catch(() => {
        if (active) setSessionError("Sessão local em modo offline de backup.");
      });
    return () => {
      active = false;
    };
  }, []);

  const controller = usePresentationController({
    book: round.book,
    reducedMotion: prefs.reducedMotion,
    soundEnabled: prefs.soundEnabled,
    soundVolume: 0.3,
    adapter: adapters.primary,
    fallbackAdapter: adapters.fallback,
  });

  const startFnRef = useRef(controller.start);
  useEffect(() => {
    startFnRef.current = controller.start;
  }, [controller.start]);

  useEffect(() => {
    if (round.runNonce === 0) return;
    const rafId = requestAnimationFrame(() => {
      startFnRef.current();
    });
    return () => cancelAnimationFrame(rafId);
  }, [round.runNonce]);

  const reportGpu = useCallback(
    (textures: number, tickers: number) => {
      const candidate = adapters.primary as { reportGpuResources?: (tex: number, tick: number) => void };
      candidate.reportGpuResources?.(textures, tickers);
    },
    [adapters],
  );

  const vs = controller.state.visualState;
  const isBusy = isFetchingRound || vs === "PREPARING" || vs === "PLAYING" || vs === "REVEALING";
  const isRevealed = vs === "REVEALING" || vs === "COMPLETED";

  const displayedCreditsMinor = isRevealed ? round.creditsAfterMinor : round.creditsBeforeMinor;
  const displayedDeltaMinor = isRevealed ? round.demoDeltaMinor : round.previousDeltaMinor;

  const revealOp = round.book.ops[2] as RevealResultOp;
  const highlightOp = round.book.ops[3];
  const payload = revealOp.payload as { symbols: readonly [SlotSymbol, SlotSymbol, SlotSymbol] };

  const handleManualSpin = async () => {
    if (isBusy) return;
    setSessionError(null);
    setOverlayOpen(false);
    setIsFetchingRound(true);
    try {
      const res = await fetch("/api/poc-13d1/demo-round", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": readCsrfToken(),
        },
        body: JSON.stringify({
          scenario_index: scenarioIdx,
          current_credits_minor: displayedCreditsMinor,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as PocDemoRoundResponse;
      setRound((prev) => ({
        runNonce: prev.runNonce + 1,
        creditsBeforeMinor: data.credits_before_minor,
        creditsAfterMinor: data.credits_after_minor,
        demoDeltaMinor: data.demo_delta_minor,
        previousDeltaMinor: prev.runNonce > 0 && isRevealed ? prev.demoDeltaMinor : 0,
        book: data.event_book,
        scenarioLabel: data.scenario_label,
      }));
    } catch {
      setSessionError("Falha ao consultar fixture local. Tente novamente.");
    } finally {
      setIsFetchingRound(false);
    }
  };

  const handleCycleScenario = () => {
    if (isBusy) return;
    const total = initialFixtures.length;
    const nextIdx = (scenarioIdx + 1) % total;
    setScenarioIdx(nextIdx);
    const nextFixture = initialFixtures[nextIdx]!;
    setRound((prev) => ({
      ...prev,
      book: nextFixture.book,
      scenarioLabel: nextFixture.label,
    }));
    controller.reset();
  };

  const outcomeText = sessionError
    ? sessionError
    : isBusy
      ? "Girando cilindros..."
      : vs === "COMPLETED"
        ? round.book.authoritative_summary.won
          ? `Condição atendida · ${round.book.authoritative_summary.multiplier_rational} · +${(round.demoDeltaMinor / 100).toFixed(2).replace(".", ",")} FCRED`
          : "Sem combinação · 0,00 FCRED"
        : "Pronto para demonstração";

  const graphicStage = (
    <LazySlotsStage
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
      onGpuStats={reportGpu}
    />
  );

  const svgFallback = (
    <EmeraldSlotsSvg
      symbols={payload.symbols}
      targets={highlightOp.targets}
      ruleId={highlightOp.rule_id}
      won={round.book.authoritative_summary.won}
      visualState={vs}
      progress={controller.state.progress}
      subscribeProgress={controller.subscribeProgress}
      reducedMotion={prefs.reducedMotion}
      accessibleText={revealOp.accessible_text}
    />
  );

  return (
    <>
      <div
        id="poc-13d1-surface"
        data-testid="poc-13d1-workspace"
        className="cz-mobile-surface cz-min-h-dvh flex flex-col overflow-x-clip bg-[var(--background)] text-[var(--foreground)]"
      >
        <header className="cz-pt-safe-compact sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--card)]/95 backdrop-blur">
          <div className="mx-auto flex h-[54px] max-w-[680px] items-center justify-between gap-2 px-3">
            <div className="flex min-w-0 items-center gap-2">
              <Link
                href="/catalog"
                data-testid="poc-back-link"
                aria-label="Voltar para Catálogo"
                className="inline-flex min-h-11 min-w-11 items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--popover)] px-2.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span className="hidden min-[380px]:inline">Catálogo</span>
              </Link>
              <h1 className="truncate font-[var(--font-display)] text-sm font-extrabold tracking-[-0.02em] min-[420px]:text-base sm:text-lg">
                Slots Esmeralda
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
              >
                {theme === "dark" ? <SunIcon /> : <Moon aria-hidden="true" className="h-4 w-4" />}
              </button>
              <button
                type="button"
                data-testid="poc-sound-btn"
                aria-pressed={prefs.soundEnabled}
                aria-label={prefs.soundEnabled ? "Silenciar áudio" : "Ativar áudio"}
                onClick={prefs.toggleSound}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
              >
                {prefs.soundEnabled ? (
                  <Volume2 aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
                ) : (
                  <VolumeX aria-hidden="true" className="h-4 w-4 text-[var(--muted-foreground)]" />
                )}
              </button>
              <button
                ref={infoTriggerRef}
                type="button"
                data-testid="poc-info-btn"
                aria-label="Abrir regras e diagnóstico da PoC"
                aria-expanded={infoOpen}
                onClick={() => setInfoOpen(true)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
              >
                <Info aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-[520px] flex-1 flex-col justify-center gap-2.5 px-3 py-3">
          <section
            aria-label="Palco integrado PoC 13D.1"
            className="w-full overflow-hidden rounded-2xl border border-[var(--accent-gold)]/45 bg-[var(--card)] shadow-md"
          >
            <EmeraldLynxMascot
              visualState={vs}
              scenarioLabel={round.scenarioLabel}
              reducedMotion={prefs.reducedMotion}
            />
            <div className="p-2.5 sm:p-3.5">
              {prefs.fallbackActive || controller.state.fallbackActive ? svgFallback : graphicStage}
            </div>
          </section>

          <div
            role="status"
            aria-live="polite"
            data-testid="poc-outcome-bar"
            className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-bold sm:text-sm ${
              vs === "COMPLETED" && round.book.authoritative_summary.won
                ? "border-[var(--primary)]/60 bg-[#0d3823] text-[#f8fafc]"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]"
            }`}
          >
            <span className="min-w-0 flex-1">{outcomeText}</span>
            {vs === "COMPLETED" && (
              <button
                ref={overlayReturnRef}
                type="button"
                data-testid="poc-open-summary-btn"
                onClick={() => setOverlayOpen(true)}
                className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-[var(--accent-gold)]/60 bg-[#181e29] px-3 text-xs font-extrabold text-[#f7e2a8]"
              >
                Resumo
              </button>
            )}
          </div>

          <div className="flex w-full items-stretch gap-2">
            <AnimatedFcredCounter
              label="Créditos Fictícios"
              valueMinor={displayedCreditsMinor}
              reducedMotion={prefs.reducedMotion}
              testId="poc-credits-counter"
            />
            <AnimatedFcredCounter
              label="Última Variação"
              valueMinor={displayedDeltaMinor}
              reducedMotion={prefs.reducedMotion}
              signed
              testId="poc-delta-counter"
            />
          </div>
        </main>

        <footer className="cz-pb-safe sticky bottom-0 z-10 border-t border-[var(--border)] bg-[var(--card)]/95 backdrop-blur">
          <div className="mx-auto flex w-full max-w-[520px] items-center justify-between gap-3 px-3 py-2.5">
            <button
              type="button"
              data-testid="poc-scenario-btn"
              disabled={isBusy}
              onClick={handleCycleScenario}
              className="inline-flex min-h-12 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)] disabled:opacity-50"
            >
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Cenário {scenarioIdx + 1}/{initialFixtures.length}</span>
            </button>

            <button
              type="button"
              data-testid="poc-spin-btn"
              disabled={isBusy}
              onClick={handleManualSpin}
              aria-label={isBusy ? "Rodada em execução" : "Girar cilindros"}
              className="inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-full border-2 border-[var(--accent-gold)] bg-[var(--primary)] px-6 text-base font-extrabold text-[var(--primary-foreground)] shadow hover:bg-[var(--primary-hover)] disabled:opacity-60"
            >
              <RotateCw aria-hidden="true" className={`h-5 w-5 ${isBusy && !prefs.reducedMotion ? "animate-spin" : ""}`} />
              <span>{isBusy ? "Girando..." : vs === "COMPLETED" ? "Girar Novamente" : "Girar"}</span>
            </button>
          </div>
        </footer>
      </div>

      <NeutralResultOverlay
        open={overlayOpen}
        onClose={() => setOverlayOpen(false)}
        returnFocusRef={overlayReturnRef}
        inertTargetId="poc-13d1-surface"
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
          <div
            ref={infoPanelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="poc-info-title"
            data-testid="poc-info-modal"
            className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 text-[var(--foreground)] shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id="poc-info-title" className="text-base font-extrabold">
                PoC Full-Stack 13D.1 · Esmeralda Clássica
              </h2>
              <button
                ref={infoCloseRef}
                type="button"
                aria-label="Fechar regras e diagnóstico"
                onClick={() => setInfoOpen(false)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--popover)]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-3 space-y-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-xs text-[var(--muted-foreground)]">
              <p><strong>Fonte:</strong> {sessionInfo?.data_source ?? "LOCAL_FIXTURE_BACKEND_13D1"}</p>
              <p><strong>Sessão:</strong> {sessionInfo?.session_id ?? "local-offline"}</p>
              <p><strong>Política:</strong> Créditos FCRED fictícios · Sem dinheiro real · Sem ledger.</p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                data-testid="poc-reduced-motion-toggle"
                aria-pressed={prefs.reducedMotion}
                onClick={prefs.toggleReducedMotion}
                className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-sm font-bold"
              >
                <span>Movimento Reduzido</span>
                <span className="text-xs text-[var(--accent-gold)]">{prefs.reducedMotion ? "Ativo" : "Desligado"}</span>
              </button>
              <button
                type="button"
                data-testid="poc-fallback-toggle"
                aria-pressed={prefs.fallbackActive}
                onClick={prefs.toggleFallback}
                className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-sm font-bold"
              >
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

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-none stroke-current" strokeWidth="2">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}
