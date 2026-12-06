"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  EMERALD_DESKTOP_NAV_ITEMS,
  EMERALD_NAV_GROUPS,
  MobileDrawer,
  MobileHeader,
  MobileSafeArea,
} from "@/components/layout/mobile";
import { createStageAdapterPair } from "@/lib/presentation/adapters";
import {
  CATALOG_V1_MODELS,
  validateEducationalParams,
  type EducationalParamInput,
} from "@/lib/presentation/catalog-v1";
import type { PlinkoStep, PresentationModelId, RevealResultOp, SlotSymbol } from "@/lib/presentation/event-book-types";
import { getDefaultFixture, getFixturesForModel } from "@/lib/presentation/fixtures";
import { usePresentationController } from "@/lib/presentation/use-presentation-controller";
import { useUiStore } from "@/stores/ui-store";
import { EmeraldParameterPanel } from "./EmeraldParameterPanel";
import { EmeraldPresentationStage } from "./EmeraldPresentationStage";
import { EmeraldReplayAndExplanation } from "./EmeraldReplayAndExplanation";
import { EmeraldCoinStage } from "./models/EmeraldCoinStage";
import { EmeraldDiceStage } from "./models/EmeraldDiceStage";
import { EmeraldLimboStage } from "./models/EmeraldLimboStage";
import { EmeraldPlinkoStage } from "./models/EmeraldPlinkoStage";

const LazyEmeraldStateLab = dynamic(
  () => import("./EmeraldStateLab").then((m) => m.EmeraldStateLab),
  { ssr: false },
);

declare global {
  interface Window {
    __czPlayingRenderCount?: number;
  }
}

const LazyRouletteStage = dynamic(
  () => import("./models/EmeraldRouletteStage").then((m) => m.EmeraldRouletteStage),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[370px] flex-col items-center gap-4">
        <div className="h-[300px] w-[300px] animate-pulse rounded-full bg-[var(--surface)]" />
        <div className="h-[54px] w-full animate-pulse rounded-xl bg-[var(--surface)]" />
      </div>
    ),
  },
);

const LazySlotsStage = dynamic(
  () => import("./models/EmeraldSlotsStage").then((m) => m.EmeraldSlotsStage),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[240px] flex-col items-center gap-4">
        <div className="h-[170px] w-full max-w-[380px] animate-pulse rounded-xl bg-[var(--surface)]" />
        <div className="h-[54px] w-full animate-pulse rounded-xl bg-[var(--surface)]" />
      </div>
    ),
  },
);

export interface EmeraldStageWorkspaceProps {
  initialModelId?: PresentationModelId;
  embedded?: boolean;
  playerMode?: boolean;
  onNavigateModel?: (nextModel: PresentationModelId) => void;
}

function defaultParamsFromFixture(modelId: PresentationModelId, fixtureId?: string): {
  fixtureId: string;
  input: EducationalParamInput;
  stakeRaw: string;
} {
  const list = getFixturesForModel(modelId);
  const entry = list.find((f) => f.id === fixtureId) ?? list[0]!;
  const bet = entry.book.ops[0].bet_params;
  const stakeMinor = entry.book.authoritative_summary.stake_minor;
  const targetVal = typeof bet.target === "number" ? bet.target : typeof bet.number === "number" ? bet.number : 6;
  return {
    fixtureId: entry.id,
    stakeRaw: String(stakeMinor),
    input: {
      mode: entry.book.model.mode,
      stakeMinor,
      target: targetVal,
      choice: typeof bet.choice === "string" ? bet.choice : "CARA",
    },
  };
}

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

export function EmeraldStageWorkspace({
  initialModelId = "roulette_eu",
  embedded = false,
  playerMode = false,
  onNavigateModel,
}: EmeraldStageWorkspaceProps) {
  const [modelId, setModelId] = useState<PresentationModelId>(initialModelId);

  const handleSelectModel = (nextModel: PresentationModelId) => {
    setModelId(nextModel);
    onNavigateModel?.(nextModel);
  };

  return (
    <EmeraldStageSession
      key={modelId}
      modelId={modelId}
      embedded={embedded}
      playerMode={playerMode}
      onSelectModel={handleSelectModel}
    />
  );
}

interface EmeraldStageSessionProps {
  modelId: PresentationModelId;
  embedded: boolean;
  playerMode: boolean;
  onSelectModel: (nextModel: PresentationModelId) => void;
}

function EmeraldStageSession({
  modelId,
  embedded,
  playerMode,
  onSelectModel,
}: EmeraldStageSessionProps) {
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const drawerOpen = useUiStore((s) => s.mobileNavOpen);
  const setDrawerOpen = useUiStore((s) => s.setMobileNavOpen);
  const hamburgerRef = useRef<HTMLButtonElement | null>(null);

  const [adapters] = useState(() => createStageAdapterPair(modelId));
  const [selectedFixtureId, setSelectedFixtureId] = useState<string>(() => getDefaultFixture(modelId).id);
  const [paramInput, setParamInput] = useState<EducationalParamInput>(
    () => defaultParamsFromFixture(modelId).input,
  );
  const [stakeRaw, setStakeRaw] = useState<string>(
    () => defaultParamsFromFixture(modelId).stakeRaw,
  );
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundVolume, setSoundVolume] = useState(0.35);
  const systemReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false,
  );
  const [reducedMotionOverride, setReducedMotionOverride] = useState<boolean | null>(null);
  const reducedMotion = reducedMotionOverride ?? systemReducedMotion;

  const fixtures = useMemo(() => getFixturesForModel(modelId), [modelId]);
  const activeFixture = useMemo(
    () => fixtures.find((f) => f.id === selectedFixtureId) ?? fixtures[0]!,
    [fixtures, selectedFixtureId],
  );
  const paramValidation = useMemo(
    () => validateEducationalParams(modelId, paramInput),
    [modelId, paramInput],
  );

  const controller = usePresentationController({
    book: activeFixture.book,
    reducedMotion,
    soundEnabled,
    soundVolume,
    adapter: adapters.primary,
    fallbackAdapter: adapters.fallback,
  });

  useEffect(() => {
    if (controller.state.visualState === "PREPARING") {
      window.__czPlayingRenderCount = 0;
    } else if (controller.state.visualState === "PLAYING") {
      window.__czPlayingRenderCount = (window.__czPlayingRenderCount ?? 0) + 1;
    }
  });

  const reportGpu = useCallback(
    (textures: number, tickers: number) => {
      const candidate = adapters.primary as { reportGpuResources?: (tex: number, tick: number) => void };
      candidate.reportGpuResources?.(textures, tickers);
    },
    [adapters],
  );

  const handleSelectModel = (nextModel: PresentationModelId) => {
    if (nextModel !== modelId) onSelectModel(nextModel);
  };

  const handleSelectFixture = (nextFixtureId: string) => {
    const def = defaultParamsFromFixture(modelId, nextFixtureId);
    setSelectedFixtureId(def.fixtureId);
    setParamInput(def.input);
    setStakeRaw(def.stakeRaw);
  };

  const handleStakeRaw = (raw: string) => {
    setStakeRaw(raw);
    const parsed = raw.trim() === "" ? Number.NaN : Number(raw);
    setParamInput((prev) => ({ ...prev, stakeMinor: parsed }));
  };

  const handleTargetRaw = (raw: string) => {
    const parsed = raw.trim() === "" ? undefined : Number(raw);
    setParamInput((prev) => ({ ...prev, target: parsed }));
  };

  const handleRestore = () => {
    const def = defaultParamsFromFixture(modelId, activeFixture.id);
    setParamInput(def.input);
    setStakeRaw(def.stakeRaw);
    controller.reset();
  };

  const book = activeFixture.book;
  const spec = CATALOG_V1_MODELS[modelId];
  const revealOp = book.ops[2] as RevealResultOp;
  const highlightOp = book.ops[3];
  const useFallback = controller.state.fallbackActive;

  const renderGraphicStage = (forceFallback: boolean) => {
    if (modelId === "roulette_eu") {
      const payload = revealOp.payload as { pocket: number };
      return (
        <div className="min-h-[370px]">
          <LazyRouletteStage
            pocket={payload.pocket}
            mode={paramInput.mode}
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
        </div>
      );
    }
    if (modelId === "slots_3x1") {
      const payload = revealOp.payload as { symbols: readonly [SlotSymbol, SlotSymbol, SlotSymbol] };
      return (
        <div className="min-h-[240px]">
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
        </div>
      );
    }
    if (modelId === "dice") {
      const payload = revealOp.payload as { dice_face: 1 | 2 | 3 | 4 | 5 | 6 };
      return (
        <EmeraldDiceStage
          diceFace={payload.dice_face}
          mode={paramInput.mode}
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
    if (modelId === "coinflip") {
      const payload = revealOp.payload as { face: "CARA" | "COROA" };
      return (
        <EmeraldCoinStage
          face={payload.face}
          choice={paramInput.choice ?? "CARA"}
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
    if (modelId === "plinko") {
      const payload = revealOp.payload as { path: readonly PlinkoStep[]; bucket: number };
      return (
        <EmeraldPlinkoStage
          path={payload.path}
          bucket={payload.bucket}
          mode={paramInput.mode}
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
    const payload = revealOp.payload as { roll: number; result_x100: number; target_x100: number };
    return (
      <EmeraldLimboStage
        roll={payload.roll}
        resultX100={payload.result_x100}
        targetX100={payload.target_x100}
        mode={paramInput.mode}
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

  const stageContent = (
    <EmeraldPresentationStage
      title={spec.title}
      subtitle={spec.subtitle}
      visualState={controller.state.visualState}
      consumerState={controller.state.consumerState}
      resourceStats={controller.state.resourceStats}
      ariaAnnouncement={controller.state.ariaAnnouncement}
      errorMessage={controller.state.errorMessage}
      soundEnabled={soundEnabled}
      soundVolume={soundVolume}
      reducedMotion={reducedMotion}
      fallbackActive={useFallback}
      fallbackReason={controller.state.fallbackReason}
      catalogHref={embedded ? "/catalog" : "/mobile-shell-preview"}
      headingLevel={embedded && !playerMode ? "h2" : "h1"}
      playerMode={playerMode}
            onToggleSound={() => setSoundEnabled((prev) => !prev)}
            onChangeVolume={setSoundVolume}
            onToggleReducedMotion={() => setReducedMotionOverride(!reducedMotion)}
            onToggleFallback={() => controller.setFallback(!useFallback, "manual_toggle")}
            onRecoverError={controller.reset}
            stageSlot={renderGraphicStage(false)}
            fallbackSlot={renderGraphicStage(true)}
            controlsSlot={
              <EmeraldParameterPanel
                modelId={modelId}
                fixtures={fixtures}
                selectedFixtureId={activeFixture.id}
                paramInput={paramInput}
                stakeRawInput={stakeRaw}
                paramValidation={paramValidation}
                visualState={controller.state.visualState}
                playerMode={playerMode}
                onSelectModel={handleSelectModel}
                onSelectFixture={handleSelectFixture}
                onChangeMode={(mode) => setParamInput((prev) => ({ ...prev, mode }))}
                onChangeStakeRaw={handleStakeRaw}
                onChangeTargetRaw={handleTargetRaw}
                onChangeChoice={(choice) => setParamInput((prev) => ({ ...prev, choice }))}
                onStart={controller.start}
                onPause={controller.pause}
                onResume={controller.resume}
                onSkip={controller.skip}
                onCancel={controller.cancel}
                onReplay={controller.replay}
                onRestoreDefaults={handleRestore}
              />
            }
            explanationSlot={
              <EmeraldReplayAndExplanation
                book={book}
                visualState={controller.state.visualState}
                activeOpSeq={controller.state.activeOpSeq}
                revealed={controller.state.revealed}
                replayCount={controller.state.replayCount}
                playerMode={playerMode}
                onReplay={controller.replay}
              />
            }
            stateLabSlot={
              playerMode ? undefined : (
                <LazyEmeraldStateLab
                  visualState={controller.state.visualState}
                  consumerState={controller.state.consumerState}
                  resourceStats={controller.state.resourceStats}
                  fallbackActive={useFallback}
                  onPreviewState={controller.previewState}
                  onSimulateContextLoss={() => controller.setFallback(true, "webgl_context_lost")}
                  onSimulateAssetFailure={controller.simulateAssetFailure}
                  onSimulateInvalidPayload={controller.simulateInvalidPayload}
                />
              )
            }
          />
  );

  if (embedded) return stageContent;

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-md focus:bg-[var(--primary)] focus:px-4 focus:text-sm focus:font-bold focus:text-[var(--primary-foreground)]"
      >
        Ir para o conteúdo
      </a>

      <div
        id="mobile-preview-shell"
        className="cz-mobile-surface cz-min-h-dvh flex flex-col bg-[var(--background)] text-[var(--foreground)]"
      >
        <div
          role="note"
          className="cz-pt-safe-compact cz-px-safe cz-short-landscape-compact flex min-h-7 items-center justify-center bg-[var(--regulatory-bar-bg)] pb-1 text-center text-[11px] font-semibold text-[var(--regulatory-bar-fg)] sm:text-xs"
        >
          Ambiente experimental CORE_ZERO com créditos fictícios FCRED · Sem dinheiro real · Demonstração educacional.
        </div>

        <MobileHeader
          drawerOpen={drawerOpen}
          drawerId="mobile-shell-drawer"
          onToggleDrawer={() => setDrawerOpen(!drawerOpen)}
          hamburgerRef={hamburgerRef}
          actions={
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
            >
              {theme === "dark" ? <Sun aria-hidden="true" className="h-4 w-4" /> : <Moon aria-hidden="true" className="h-4 w-4" />}
            </button>
          }
        />

        <header
          data-testid="desktop-t3-handoff-header"
          aria-label="Cabeçalho desktop Esmeralda Clássica"
          className="sticky top-0 z-[30] hidden bg-[var(--card)] lg:block"
        >
          <div className="h-16 border-b border-[var(--border)]">
            <div className="mx-auto flex h-full max-w-[1120px] items-center justify-between gap-4 px-6">
              <Link href="/mobile-shell-preview" className="inline-flex min-h-11 items-center gap-2.5 text-[var(--foreground)]">
                <span className="inline-grid h-[34px] w-[34px] place-items-center rounded-lg bg-gradient-to-br from-[#16b364] to-[#0f8a4b] text-[15px] font-extrabold text-[#06180e]">
                  ◆
                </span>
                <span className="text-[22px] font-normal tracking-[-0.02em]">
                  core<strong className="font-bold">zero</strong>
                  <span className="font-extrabold text-[var(--primary)]">.</span>
                </span>
              </Link>
              <button
                type="button"
                aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
                onClick={toggleTheme}
                className="inline-flex min-h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
              >
                {theme === "dark" ? <Sun aria-hidden="true" className="h-4 w-4" /> : <Moon aria-hidden="true" className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <nav aria-label="Navegação horizontal Esmeralda" className="h-12 border-b border-[var(--border)] bg-[var(--surface)]">
            <div className="mx-auto flex h-full max-w-[1120px] items-center justify-center gap-1 px-6">
              {EMERALD_DESKTOP_NAV_ITEMS.slice(0, 5).map((item) => (
                <Link
                  key={item.id}
                  href={item.id === "explore" ? "/mobile-shell-preview" : `/mobile-shell-preview/stage/${item.id === "roulette" ? "roulette_eu" : item.id === "slots" ? "slots_3x1" : item.id === "dice" ? "dice" : "roulette_eu"}`}
                  className="inline-flex min-h-11 items-center whitespace-nowrap rounded-md px-3 text-xs font-bold uppercase tracking-[0.03em] text-[var(--foreground)] hover:bg-[var(--popover)]"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </nav>
        </header>

        <MobileSafeArea as="main" id="main-content" bottom className="mx-auto w-full max-w-[1120px] flex-1">
          {stageContent}
        </MobileSafeArea>
      </div>

      <MobileDrawer
        id="mobile-shell-drawer"
        open={drawerOpen}
        groups={EMERALD_NAV_GROUPS}
        currentPath={`/mobile-shell-preview/stage/${modelId}`}
        inertTargetId="mobile-preview-shell"
        returnFocusRef={hamburgerRef}
        onClose={() => setDrawerOpen(false)}
      />
    </>
  );
}
