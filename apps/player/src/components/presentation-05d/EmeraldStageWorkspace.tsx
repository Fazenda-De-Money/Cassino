"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Moon, PlusCircle, Sun, Volume2, VolumeX, Wallet } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { LIMBO_TARGET_X100 } from "@core-zero/consumer-lab";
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
import type { EventBookV1, PlinkoStep, PresentationModelId, RevealResultOp, SlotSymbol } from "@/lib/presentation/event-book-types";
import { getDefaultFixture, getFixturesForModel } from "@/lib/presentation/fixtures";
import { usePresentationController } from "@/lib/presentation/use-presentation-controller";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";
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

interface RecentSessionRound {
  id: string;
  label: string;
  valueLabel: string;
  won: boolean;
  payoutMinor: number;
  stakeMinor: number;
}

const SESSION_BALANCE_STORAGE_KEY = "cz_fcred_session_balance_v1";
const SESSION_BALANCE_EVENT = "cz-fcred-balance-change";
const INITIAL_SESSION_BALANCE_MINOR = 100000;

function readSessionBalance(): number {
  if (typeof window === "undefined") return INITIAL_SESSION_BALANCE_MINOR;
  try {
    const saved = window.sessionStorage.getItem(SESSION_BALANCE_STORAGE_KEY);
    if (saved !== null) {
      const parsed = Number(saved);
      if (Number.isInteger(parsed) && parsed >= 0) return parsed;
    }
  } catch {
    // Ignora indisponibilidade de sessionStorage
  }
  return INITIAL_SESSION_BALANCE_MINOR;
}

function subscribeSessionBalance(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(SESSION_BALANCE_EVENT, cb);
  return () => window.removeEventListener(SESSION_BALANCE_EVENT, cb);
}

function writeSessionBalance(nextMinor: number): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SESSION_BALANCE_STORAGE_KEY, String(Math.max(0, nextMinor)));
    window.dispatchEvent(new Event(SESSION_BALANCE_EVENT));
  } catch {
    // Ignora indisponibilidade de sessionStorage
  }
}

function formatShortOutcomeChip(book: EventBookV1): string {
  const s = book.authoritative_summary;
  if (book.model.model_id === "limbo") {
    const parts = s.value.split(":");
    const x100 = Number(parts[1] ?? 100);
    return `${(x100 / 100).toFixed(2).replace(".", ",")}×`;
  }
  if (book.model.model_id === "plinko") {
    const mult = s.multiplier_num / s.multiplier_den;
    return `${mult % 1 === 0 ? mult.toFixed(0) : mult.toFixed(2).replace(".", ",")}×`;
  }
  if (book.model.model_id === "roulette_eu") {
    const pocket = s.value.split(":")[0] ?? s.value;
    return `#${pocket}`;
  }
  return s.won ? `+${formatFcredMinor(s.payout_minor)}` : s.value;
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
  const [soundEnabled, setSoundEnabled] = useState(() => playerMode);
  const [soundVolume, setSoundVolume] = useState(0.5);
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
  const [liveBook, setLiveBook] = useState<EventBookV1 | null>(null);
  const balanceMinor = useSyncExternalStore(
    subscribeSessionBalance,
    readSessionBalance,
    () => INITIAL_SESSION_BALANCE_MINOR,
  );
  const [lastDeltaMinor, setLastDeltaMinor] = useState<number | null>(null);
  const [recentRounds, setRecentRounds] = useState<RecentSessionRound[]>([]);
  const [isRequestingRound, setIsRequestingRound] = useState(false);
  const [roundError, setRoundError] = useState<string | null>(null);

  const pendingRoundRef = useRef<{
    roundId: string;
    stakeMinor: number;
    payoutMinor: number;
    won: boolean;
    valueLabel: string;
    label: string;
  } | null>(null);
  const settledRoundsRef = useRef<Set<string>>(new Set());

  const updateBalance = useCallback((updater: (prev: number) => number) => {
    const current = readSessionBalance();
    writeSessionBalance(Math.max(0, updater(current)));
  }, []);

  const currentBook = liveBook ?? activeFixture.book;

  const paramValidation = useMemo(
    () => validateEducationalParams(modelId, paramInput),
    [modelId, paramInput],
  );

  const controller = usePresentationController({
    book: currentBook,
    reducedMotion,
    soundEnabled,
    soundVolume,
    adapter: adapters.primary,
    fallbackAdapter: adapters.fallback,
  });

  useEffect(() => {
    if (!playerMode) return;
    const vs = controller.state.visualState;
    if (vs !== "REVEALING" && vs !== "COMPLETED") return;
    const pending = pendingRoundRef.current;
    if (!pending || settledRoundsRef.current.has(pending.roundId)) return;
    settledRoundsRef.current.add(pending.roundId);
    pendingRoundRef.current = null;
    if (pending.payoutMinor > 0) {
      updateBalance((prev) => prev + pending.payoutMinor);
    }
    setLastDeltaMinor(pending.payoutMinor - pending.stakeMinor);
    setRecentRounds((prev) => [
      {
        id: pending.roundId,
        label: pending.label,
        valueLabel: pending.valueLabel,
        won: pending.won,
        payoutMinor: pending.payoutMinor,
        stakeMinor: pending.stakeMinor,
      },
      ...prev.slice(0, 9),
    ]);
  }, [controller.state.visualState, playerMode, updateBalance]);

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
    setLiveBook(null);
    setRoundError(null);
    setSelectedFixtureId(def.fixtureId);
    setParamInput(def.input);
    setStakeRaw(def.stakeRaw);
  };

  const resetIdleAfterOutcome = () => {
    if (
      playerMode &&
      (controller.state.visualState === "COMPLETED" || controller.state.visualState === "CANCELLED")
    ) {
      setLiveBook(null);
      controller.reset();
    }
  };

  const handleStakeRaw = (raw: string) => {
    setStakeRaw(raw);
    setRoundError(null);
    const parsed = raw.trim() === "" ? Number.NaN : Number(raw);
    setParamInput((prev) => ({ ...prev, stakeMinor: parsed }));
  };

  const handleTargetRaw = (raw: string) => {
    resetIdleAfterOutcome();
    setRoundError(null);
    const parsed = raw.trim() === "" ? undefined : Number(raw);
    setParamInput((prev) => ({ ...prev, target: parsed }));
  };

  const handleChangeMode = (mode: string) => {
    resetIdleAfterOutcome();
    setRoundError(null);
    setParamInput((prev) => ({ ...prev, mode }));
  };

  const handleChangeChoice = (choice: "CARA" | "COROA") => {
    resetIdleAfterOutcome();
    setRoundError(null);
    setParamInput((prev) => ({ ...prev, choice }));
  };

  const handleRefillBalance = () => {
    setRoundError(null);
    updateBalance((prev) => prev + INITIAL_SESSION_BALANCE_MINOR);
  };

  const handleChangeTarget = (raw: string) => {
    controller.playUiClick("select");
    handleTargetRaw(raw);
  };

  const handleChangeModeWithSound = (mode: string) => {
    controller.playUiClick("select");
    handleChangeMode(mode);
  };

  const handleChangeChoiceWithSound = (choice: "CARA" | "COROA") => {
    controller.playUiClick("select");
    handleChangeChoice(choice);
  };

  const handlePlayLiveRound = async () => {
    controller.playUiClick("bet");
    if (!paramValidation.valid || isRequestingRound) return;
    if (balanceMinor < paramInput.stakeMinor) {
      setRoundError("Saldo FCRED insuficiente para esta aposta.");
      return;
    }

    const debitMinor = paramInput.stakeMinor;
    setRoundError(null);
    setLastDeltaMinor(null);
    setIsRequestingRound(true);
    updateBalance((prev) => prev - debitMinor);

    try {
      const response = await fetch("/api/play/round", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelId,
          mode: paramInput.mode,
          stakeMinor: debitMinor,
          target: paramInput.target,
          choice: modelId === "coinflip" ? paramInput.choice ?? "CARA" : undefined,
        }),
      });
      const json = (await response.json()) as { book?: EventBookV1; error?: string };
      if (!response.ok || !json.book) {
        updateBalance((prev) => prev + debitMinor);
        setRoundError(json.error ?? "Não foi possível sortear a rodada.");
        return;
      }

      const nextBook = json.book;
      pendingRoundRef.current = {
        roundId: nextBook.authoritative_summary.round_id,
        stakeMinor: nextBook.authoritative_summary.stake_minor,
        payoutMinor: nextBook.authoritative_summary.payout_minor,
        won: nextBook.authoritative_summary.won,
        valueLabel: formatShortOutcomeChip(nextBook),
        label: nextBook.authoritative_summary.label,
      };
      setLiveBook(nextBook);
      controller.start(nextBook);
    } catch {
      updateBalance((prev) => prev + debitMinor);
      setRoundError("Falha de conexão com o servidor de rodadas.");
    } finally {
      setIsRequestingRound(false);
    }
  };

  const handleRestore = () => {
    const def = defaultParamsFromFixture(modelId, activeFixture.id);
    setLiveBook(null);
    setRoundError(null);
    setParamInput(def.input);
    setStakeRaw(def.stakeRaw);
    controller.reset();
  };

  const book = currentBook;
  const spec = CATALOG_V1_MODELS[modelId];
  const revealOp = book.ops[2] as RevealResultOp;
  const highlightOp = book.ops[3];
  const useFallback = controller.state.fallbackActive;
  const activeVisualMode =
    controller.state.visualState === "IDLE" ? paramInput.mode : book.model.mode;

  const renderGraphicStage = (forceFallback: boolean) => {
    if (modelId === "roulette_eu") {
      const payload = revealOp.payload as { pocket: number };
      return (
        <div className="min-h-[370px]">
          <LazyRouletteStage
            pocket={payload.pocket}
            mode={activeVisualMode}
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
          mode={activeVisualMode}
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
          mode={activeVisualMode}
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
    const effectiveTargetX100 =
      controller.state.visualState === "IDLE"
        ? (LIMBO_TARGET_X100[paramInput.mode] ?? payload.target_x100)
        : payload.target_x100;
    return (
      <EmeraldLimboStage
        roll={payload.roll}
        resultX100={payload.result_x100}
        targetX100={effectiveTargetX100}
        mode={activeVisualMode}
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

  const sessionBarNode = playerMode ? (
    <div
      data-testid="live-session-bar"
      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2f384e] bg-[#161a26] px-3.5 py-2.5"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.04em] text-[#94a3b8]">
          <Wallet aria-hidden="true" className="h-4 w-4 text-[#16b364]" />
          <span>Banca</span>
        </span>
        <strong data-testid="session-balance-value" className="font-mono text-base font-black tabular-nums text-[#f8fafc]">
          {formatFcredMinor(balanceMinor)}
        </strong>
        {lastDeltaMinor !== null && (
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-black tabular-nums ${
              lastDeltaMinor >= 0
                ? "bg-[#12452b] text-[#34d399]"
                : "bg-[#2e2111] text-[#fbbf24]"
            }`}
          >
            {lastDeltaMinor >= 0 ? `+${formatFcredMinor(lastDeltaMinor)}` : formatFcredMinor(lastDeltaMinor)}
          </span>
        )}
        <button
          type="button"
          onClick={handleRefillBalance}
          className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[#343c52] bg-[#1f2536] px-2.5 text-xs font-bold text-[#fde68a] hover:border-[#e5b54d]"
        >
          <PlusCircle aria-hidden="true" className="h-3.5 w-3.5" />
          <span>+1.000 F</span>
        </button>
      </div>

      <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
        {recentRounds.length > 0 && (
          <div aria-label="Últimas rodadas" className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none]">
            {recentRounds.slice(0, 6).map((r) => (
              <span
                key={r.id}
                className={`inline-flex shrink-0 items-center rounded-md border px-2 py-1 font-mono text-[11px] font-black tabular-nums ${
                  r.won
                    ? "border-[#16b364]/60 bg-[#12452b] text-[#86efac]"
                    : "border-[#343c52] bg-[#1c2130] text-[#94a3b8]"
                }`}
              >
                {r.valueLabel}
              </span>
            ))}
          </div>
        )}
        <button
          type="button"
          aria-pressed={soundEnabled}
          aria-label={soundEnabled ? "Silenciar efeitos sonoros" : "Ativar efeitos sonoros"}
          onClick={() => setSoundEnabled((prev) => !prev)}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-[#343c52] bg-[#1f2536] text-[#f8fafc] hover:border-[#16b364]"
        >
          {soundEnabled ? (
            <Volume2 aria-hidden="true" className="h-4 w-4 text-[#16b364]" />
          ) : (
            <VolumeX aria-hidden="true" className="h-4 w-4 text-[#94a3b8]" />
          )}
        </button>
      </div>
    </div>
  ) : undefined;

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
      sessionBarSlot={sessionBarNode}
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
          balanceMinor={playerMode ? balanceMinor : undefined}
          isRequestingRound={isRequestingRound}
          roundError={roundError}
          onRefillBalance={handleRefillBalance}
          onUiClick={controller.playUiClick}
          onSelectModel={handleSelectModel}
          onSelectFixture={handleSelectFixture}
          onChangeMode={handleChangeModeWithSound}
          onChangeStakeRaw={handleStakeRaw}
          onChangeTargetRaw={handleChangeTarget}
          onChangeChoice={handleChangeChoiceWithSound}
          onStart={playerMode ? () => { void handlePlayLiveRound(); } : () => controller.start()}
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
