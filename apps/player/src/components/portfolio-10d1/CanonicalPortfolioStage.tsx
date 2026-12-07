"use client";

import dynamic from "next/dynamic";
import { RefreshCw } from "lucide-react";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { EmeraldCoinStage } from "@/components/presentation-05d/models/EmeraldCoinStage";
import { EmeraldDiceStage } from "@/components/presentation-05d/models/EmeraldDiceStage";
import { createStageAdapterPair } from "@/lib/presentation/adapters";
import { CATALOG_V1_MODELS } from "@/lib/presentation/catalog-v1";
import type { PresentationModelId, RevealResultOp, SlotSymbol } from "@/lib/presentation/event-book-types";
import { getFixturesForModel } from "@/lib/presentation/fixtures";
import { usePresentationController } from "@/lib/presentation/use-presentation-controller";
import { PortfolioGameShell } from "./PortfolioGameShell";

const LazyRouletteStage = dynamic(
  () => import("@/components/presentation-05d/models/EmeraldRouletteStage").then((m) => m.EmeraldRouletteStage),
  { ssr: false, loading: () => <div className="h-[260px] animate-pulse rounded-xl bg-[var(--surface)]" /> },
);

const LazySlotsStage = dynamic(
  () => import("@/components/presentation-05d/models/EmeraldSlotsStage").then((m) => m.EmeraldSlotsStage),
  { ssr: false, loading: () => <div className="h-[170px] animate-pulse rounded-xl bg-[var(--surface)]" /> },
);

const PRIMARY_LABELS: Record<PresentationModelId, string> = {
  roulette_eu: "Girar Roleta",
  slots_3x1: "Girar Cilindros",
  dice: "Lançar Dado",
  coinflip: "Lançar Moeda",
};

const MODEL_RULES: Record<PresentationModelId, readonly string[]> = {
  roulette_eu: [
    "Roda europeia com 37 casas (0 a 36) em ordem oficial.",
    "Executa cenário sintético pré-validado via Presentation V1.",
    "Resultados apresentados exclusivamente com FCRED fictício.",
  ],
  slots_3x1: [
    "Três cilindros independentes com símbolos do tema Esmeralda.",
    "Pára na linha central conforme regra do evento selecionado.",
    "Animação determinística sem conexão com dinheiro real.",
  ],
  dice: [
    "Dado cúbico de 6 faces equiprováveis (1 a 6).",
    "Indica face sorteada após conclusão da rolagem.",
    "Inclui modo alternativo acessível de leitura direta.",
  ],
  coinflip: [
    "Moeda binomial com duas faces possíveis: CARA ou COROA.",
    "Compara o desfecho com a escolha do cenário sintético.",
    "Áudio e movimento reduzido opcionais neste menu.",
  ],
};

function subscribeReducedMotion(cb: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getReducedMotionSnapshot() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function CanonicalPortfolioStage({ modelId }: { modelId: PresentationModelId }) {
  const [adapters] = useState(() => createStageAdapterPair(modelId));
  const fixtures = useMemo(() => getFixturesForModel(modelId), [modelId]);
  const [fixtureIdx, setFixtureIdx] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const systemReduced = useSyncExternalStore(subscribeReducedMotion, getReducedMotionSnapshot, () => false);
  const [reducedOverride, setReducedOverride] = useState<boolean | null>(null);
  const reducedMotion = reducedOverride ?? systemReduced;

  const activeFixture = fixtures[fixtureIdx] ?? fixtures[0]!;
  const book = activeFixture.book;
  const spec = CATALOG_V1_MODELS[modelId];
  const revealOp = book.ops[2] as RevealResultOp;
  const highlightOp = book.ops[3];
  const betParams = book.ops[0].bet_params;

  const controller = usePresentationController({
    book,
    reducedMotion,
    soundEnabled,
    soundVolume: 0.35,
    adapter: adapters.primary,
    fallbackAdapter: adapters.fallback,
  });

  const reportGpu = useCallback(
    (textures: number, tickers: number) => {
      const candidate = adapters.primary as { reportGpuResources?: (tex: number, tick: number) => void };
      candidate.reportGpuResources?.(textures, tickers);
    },
    [adapters],
  );

  const renderGraphicStage = (forceFallback: boolean) => {
    if (modelId === "roulette_eu") {
      const payload = revealOp.payload as { pocket: number };
      return (
        <LazyRouletteStage
          pocket={payload.pocket}
          mode={book.model.mode}
          won={book.authoritative_summary.won}
          visualState={controller.state.visualState}
          progress={controller.state.progress}
          subscribeProgress={controller.subscribeProgress}
          reducedMotion={reducedMotion}
          accessibleText={revealOp.accessible_text}
          useFallback={forceFallback}
          onFallbackRequired={(reason) => controller.setFallback(true, reason)}
          onGpuStats={reportGpu}
        />
      );
    }
    if (modelId === "slots_3x1") {
      const payload = revealOp.payload as { symbols: readonly [SlotSymbol, SlotSymbol, SlotSymbol] };
      return (
        <LazySlotsStage
          symbols={payload.symbols}
          targets={highlightOp.targets}
          ruleId={highlightOp.rule_id}
          won={book.authoritative_summary.won}
          visualState={controller.state.visualState}
          progress={controller.state.progress}
          subscribeProgress={controller.subscribeProgress}
          reducedMotion={reducedMotion}
          accessibleText={revealOp.accessible_text}
          useFallback={forceFallback}
          onFallbackRequired={(reason) => controller.setFallback(true, reason)}
          onGpuStats={reportGpu}
        />
      );
    }
    if (modelId === "dice") {
      const payload = revealOp.payload as { dice_face: 1 | 2 | 3 | 4 | 5 | 6 };
      return (
        <EmeraldDiceStage
          diceFace={payload.dice_face}
          mode={book.model.mode}
          won={book.authoritative_summary.won}
          visualState={controller.state.visualState}
          progress={controller.state.progress}
          subscribeProgress={controller.subscribeProgress}
          reducedMotion={reducedMotion}
          useFallback={forceFallback}
          accessibleText={revealOp.accessible_text}
        />
      );
    }
    const payload = revealOp.payload as { face: "CARA" | "COROA" };
    return (
      <EmeraldCoinStage
        face={payload.face}
        choice={typeof betParams.choice === "string" ? betParams.choice : "CARA"}
        won={book.authoritative_summary.won}
        visualState={controller.state.visualState}
        progress={controller.state.progress}
        subscribeProgress={controller.subscribeProgress}
        reducedMotion={reducedMotion}
        useFallback={forceFallback}
        accessibleText={revealOp.accessible_text}
      />
    );
  };

  const vs = controller.state.visualState;
  const isBusy = vs === "PREPARING" || vs === "PLAYING" || vs === "REVEALING";
  const isCompleted = vs === "COMPLETED";

  const outcomeText =
    isBusy
      ? "Apresentação em andamento..."
      : isCompleted
        ? revealOp.accessible_text
        : vs === "CANCELLED"
          ? "Apresentação interrompida."
          : `Pronto · Cenário ${fixtureIdx + 1}/${fixtures.length}`;

  const outcomeTone = isBusy
    ? "active"
    : isCompleted
      ? book.authoritative_summary.won
        ? "win"
        : "neutral"
      : "idle";

  const handlePrimary = () => {
    if (isBusy) return;
    if (isCompleted) {
      controller.replay();
      return;
    }
    controller.start();
  };

  const handleCycleScenario = () => {
    if (isBusy) return;
    setFixtureIdx((prev) => (prev + 1) % fixtures.length);
  };

  return (
    <PortfolioGameShell
      title={spec.title}
      kindLabel="Modelo V1 · SDK 0.2.0"
      rules={MODEL_RULES[modelId]}
      technicalStudioHref={`/mobile-shell-preview/stage/${modelId}`}
      soundEnabled={soundEnabled}
      onToggleSound={() => setSoundEnabled((prev) => !prev)}
      reducedMotion={reducedMotion}
      onToggleReducedMotion={() => setReducedOverride(!reducedMotion)}
      fallbackActive={controller.state.fallbackActive}
      onToggleFallback={() => controller.setFallback(!controller.state.fallbackActive, "manual_toggle")}
      outcomeText={outcomeText}
      outcomeTone={outcomeTone}
      stageSlot={renderGraphicStage(false)}
      fallbackSlot={renderGraphicStage(true)}
      controlsSlot={
        <>
          <button
            type="button"
            data-testid="portfolio-primary-cta"
            disabled={isBusy}
            onClick={handlePrimary}
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-base font-extrabold text-[var(--primary-foreground)] transition-opacity hover:bg-[var(--primary-hover)] disabled:opacity-60"
          >
            {isBusy ? "Executando..." : isCompleted ? "Jogar Novamente" : PRIMARY_LABELS[modelId]}
          </button>
          {fixtures.length > 1 && (
            <button
              type="button"
              data-testid="portfolio-scenario-btn"
              disabled={isBusy}
              onClick={handleCycleScenario}
              aria-label={`Alternar cenário sintético (${fixtureIdx + 1} de ${fixtures.length})`}
              className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)] disabled:opacity-50"
            >
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Cenário {fixtureIdx + 1}/{fixtures.length}</span>
            </button>
          )}
        </>
      }
    />
  );
}
