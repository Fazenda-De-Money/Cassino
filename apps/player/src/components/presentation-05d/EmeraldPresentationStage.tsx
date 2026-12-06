"use client";

import Link from "next/link";
import { ArrowLeft, Eye, Maximize2, Minimize2, SlidersHorizontal, Sparkles, Volume2, VolumeX, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useModalAccessibility } from "@/components/layout/mobile/useModalAccessibility";
import { RendererErrorBoundary } from "@/components/renderer/RendererErrorBoundary";
import type { VisualPresentationState } from "@/lib/presentation/event-book-types";
import type { ConsumerResourceStats, ConsumerState } from "@/lib/presentation/sdk-bridge";
import type { FallbackReason } from "@/lib/presentation/use-presentation-controller";

export interface EmeraldPresentationStageProps {
  title: string;
  subtitle: string;
  visualState: VisualPresentationState;
  ariaAnnouncement: string;
  errorMessage: string | null;
  soundEnabled: boolean;
  soundVolume: number;
  reducedMotion: boolean;
  fallbackActive: boolean;
  fallbackReason: FallbackReason;
  onToggleSound: () => void;
  onChangeVolume: (volume: number) => void;
  onToggleReducedMotion: () => void;
  onToggleFallback: () => void;
  onRecoverError: () => void;
  stageSlot: ReactNode;
  fallbackSlot: ReactNode;
  controlsSlot: ReactNode;
  explanationSlot: ReactNode;
  sessionBarSlot?: ReactNode;
  winVfxSlot?: ReactNode;
  stateLabSlot?: ReactNode;
  consumerState?: ConsumerState;
  resourceStats?: ConsumerResourceStats | null;
  catalogHref?: string;
  headingLevel?: "h1" | "h2";
  playerMode?: boolean;
}

const STATE_LABELS: Record<VisualPresentationState, string> = {
  IDLE: "IDLE · Disponível",
  PREPARING: "PREPARING · Carregando",
  PLAYING: "PLAYING · Executando",
  REVEALING: "REVEALING · Revelando",
  COMPLETED: "COMPLETED · Resultado exibido",
  PAUSED: "PAUSED · Pausado",
  CANCELLED: "CANCELLED · Cancelado",
  ERROR: "ERROR · Erro",
};

export function EmeraldPresentationStage({
  title,
  subtitle,
  visualState,
  ariaAnnouncement,
  errorMessage,
  soundEnabled,
  soundVolume,
  reducedMotion,
  fallbackActive,
  fallbackReason,
  onToggleSound,
  onChangeVolume,
  onToggleReducedMotion,
  onToggleFallback,
  onRecoverError,
  stageSlot,
  fallbackSlot,
  controlsSlot,
  explanationSlot,
  sessionBarSlot,
  winVfxSlot,
  stateLabSlot,
  consumerState,
  resourceStats,
  catalogHref = "/mobile-shell-preview",
  headingLevel = "h1",
  playerMode = false,
}: EmeraldPresentationStageProps) {
  const HeadingTag = headingLevel;
  const stageContainerRef = useRef<HTMLElement | null>(null);
  const optionsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const optionsModalRef = useRef<HTMLDivElement | null>(null);
  const optionsCloseRef = useRef<HTMLButtonElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);

  useModalAccessibility({
    open: Boolean(playerMode && optionsOpen),
    panelRef: optionsModalRef,
    initialFocusRef: optionsCloseRef,
    returnFocusRef: optionsTriggerRef,
    autoCloseMinWidthPx: 99999,
    onClose: () => setOptionsOpen(false),
  });

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    } else {
      void el.requestFullscreen?.().catch(() => {});
    }
  }, []);

  const stateBadgeStyle =
    visualState === "COMPLETED"
      ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
      : visualState === "ERROR"
        ? "border-rose-500/70 bg-rose-500/15 text-[var(--foreground)]"
        : visualState === "PLAYING" || visualState === "REVEALING"
          ? "border-[var(--accent-gold)] bg-[var(--popover)] text-[var(--accent-gold)]"
          : "border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]";

  return (
    <section
      ref={stageContainerRef}
      data-testid="emerald-presentation-stage"
      data-visual-state={visualState}
      data-reduced-motion={reducedMotion ? "true" : "false"}
      aria-label={`Palco de apresentação ${title}`}
      className={playerMode ? "cz-motion-enter mx-auto w-full max-w-[1120px] py-1 sm:py-3" : "cz-motion-enter mx-auto w-full max-w-[1120px] py-4 sm:py-6"}
    >
      {playerMode ? (
        <>
          <div className="mb-2 flex min-h-11 items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Link
                href={catalogHref}
                data-testid="back-to-catalog-link"
                aria-label="Voltar ao catálogo"
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Catálogo</span>
              </Link>
              <HeadingTag className="truncate font-[var(--font-display)] text-lg font-extrabold tracking-[-0.02em] text-[var(--foreground)] sm:text-2xl">
                {title}
              </HeadingTag>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                data-testid="toggle-fallback-btn"
                aria-pressed={fallbackActive}
                aria-label={fallbackActive ? "Desativar modo acessível SVG/DOM" : "Ativar modo acessível SVG/DOM"}
                onClick={onToggleFallback}
                className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
              >
                <Eye aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
                <span className="hidden md:inline">{fallbackActive ? "Modo SVG" : "Acessível"}</span>
              </button>
              <button
                ref={optionsTriggerRef}
                type="button"
                data-testid="toggle-stage-options-btn"
                aria-expanded={optionsOpen}
                aria-label="Abrir regras, acessibilidade e opções"
                onClick={() => setOptionsOpen(true)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
              >
                <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          </div>

          {optionsOpen && (
            <div
              className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center"
              onClick={(e) => {
                if (e.target === e.currentTarget) setOptionsOpen(false);
              }}
            >
              <div
                ref={optionsModalRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="stage-options-modal-title"
                data-testid="stage-options-modal"
                className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 text-[var(--foreground)] shadow-2xl"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <h2 id="stage-options-modal-title" className="text-base font-extrabold">
                      {title}
                    </h2>
                    <p className="text-xs font-semibold text-[var(--accent-gold)]">Modelo V1 · SDK 0.2.0</p>
                  </div>
                  <button
                    ref={optionsCloseRef}
                    type="button"
                    aria-label="Fechar opções e acessibilidade"
                    onClick={() => setOptionsOpen(false)}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
                  >
                    <X aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>

                <p className="mb-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--muted-foreground)]">
                  Ambiente experimental CORE_ZERO com créditos fictícios FCRED. Sem dinheiro real ou apostas.
                </p>

                <div className="space-y-2">
                  <button
                    type="button"
                    data-testid="toggle-sound-btn"
                    aria-pressed={soundEnabled}
                    onClick={onToggleSound}
                    className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-xs font-bold text-[var(--foreground)]"
                  >
                    <span className="inline-flex items-center gap-2">
                      {soundEnabled ? <Volume2 aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" /> : <VolumeX aria-hidden="true" className="h-4 w-4 text-[var(--muted-foreground)]" />}
                      <span>Áudio da apresentação</span>
                    </span>
                    <span className="text-[var(--accent-gold)]">{soundEnabled ? "Ligado" : "Desligado"}</span>
                  </button>
                  {soundEnabled && (
                    <label className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-xs font-semibold text-[var(--foreground)]">
                      <span>Volume</span>
                      <input type="range" min={0.1} max={1} step={0.1} value={soundVolume} onChange={(e) => onChangeVolume(Number(e.target.value))} className="h-6 w-28 accent-[var(--primary)]" />
                    </label>
                  )}
                  <button
                    type="button"
                    data-testid="toggle-reduced-motion-btn"
                    aria-pressed={reducedMotion}
                    onClick={onToggleReducedMotion}
                    className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-xs font-bold text-[var(--foreground)]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Sparkles aria-hidden="true" className="h-4 w-4 text-[var(--accent-gold)]" />
                      <span>Movimento Reduzido</span>
                    </span>
                    <span className="text-[var(--accent-gold)]">{reducedMotion ? "Ativo" : "Desligado"}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="toggle-fullscreen-btn"
                    aria-pressed={isFullscreen}
                    onClick={handleToggleFullscreen}
                    className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-xs font-bold text-[var(--foreground)]"
                  >
                    <span className="inline-flex items-center gap-2">
                      {isFullscreen ? <Minimize2 aria-hidden="true" className="h-4 w-4" /> : <Maximize2 aria-hidden="true" className="h-4 w-4" />}
                      <span>Tela Cheia</span>
                    </span>
                    <span className="text-[var(--accent-gold)]">{isFullscreen ? "Ativa" : "Normal"}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {sessionBarSlot && <div className="mb-3">{sessionBarSlot}</div>}

          <div className="cz-stage-grid grid gap-3 lg:grid-cols-[1.22fr_1fr] lg:items-start">
            <div className="cz-stage-visual-col relative rounded-2xl border border-[#2f384e] bg-gradient-to-b from-[#1a202d] to-[#131722] p-2.5 shadow-[var(--elev-2)] sm:p-5 lg:col-start-1 lg:row-start-1">
              {winVfxSlot}
              {fallbackActive && (
                <div data-testid="fallback-active-notice" className="mb-3 rounded-lg border border-[var(--accent-gold)]/50 bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--foreground)]">
                  Visualização acessível ativa (SVG/DOM). Resultado preservado.
                </div>
              )}
              {visualState === "ERROR" && errorMessage ? (
                <div data-testid="stage-error-panel" role="alert" className="space-y-3 rounded-xl border border-rose-500/60 bg-rose-500/10 p-4 text-sm text-[var(--foreground)]">
                  <p className="font-bold">Execução bloqueada:</p>
                  <p className="text-xs text-[var(--muted-foreground)]">{errorMessage}</p>
                  <button type="button" data-testid="recover-error-btn" onClick={onRecoverError} className="inline-flex min-h-11 items-center rounded-lg bg-[var(--primary)] px-4 text-xs font-bold text-[var(--primary-foreground)]">
                    Restaurar fixture validada
                  </button>
                </div>
              ) : (
                <RendererErrorBoundary fallback={fallbackSlot}>
                  {fallbackActive ? fallbackSlot : stageSlot}
                </RendererErrorBoundary>
              )}
            </div>

            <div className="cz-stage-controls-col space-y-3 lg:col-start-2 lg:row-span-2 lg:row-start-1">
              {controlsSlot}
            </div>

            <div className="space-y-2 lg:col-start-1 lg:row-start-2">
              <div className="flex items-center justify-between gap-2 px-1">
                <span data-testid="visual-state-badge" className={`cz-motion-state inline-flex min-h-7 items-center rounded-md border px-2.5 text-xs font-bold ${stateBadgeStyle}`}>
                  {STATE_LABELS[visualState]}
                </span>
                {reducedMotion && (
                  <span data-testid="reduced-motion-state-badge" className="text-[11px] font-semibold text-[var(--accent-gold)]">
                    Movimento Reduzido
                  </span>
                )}
              </div>
              {explanationSlot}
            </div>
          </div>

          <div data-testid="stage-aria-live" aria-live="polite" aria-atomic="true" className="sr-only">
            {ariaAnnouncement}
          </div>
        </>
      ) : (
        <>
          {/* Topo do Palco */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 sm:p-4">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <Link
            href={catalogHref}
            data-testid="back-to-catalog-link"
            className="cz-motion-interactive inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-3 text-sm font-bold text-[var(--foreground)] hover:border-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>Catálogo</span>
          </Link>
          <div className="min-w-0">
            <HeadingTag className="truncate font-[var(--font-display)] text-lg font-extrabold tracking-[-0.02em] text-[var(--foreground)] sm:text-2xl">
              {title}
            </HeadingTag>
            <p className="text-xs text-[var(--muted-foreground)] sm:text-sm">{subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="data-source-badge"
            className="inline-flex min-h-8 items-center rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[11px] font-bold tracking-[0.03em] text-[var(--accent-gold)]"
          >
            DATA_SOURCE = SYNTHETIC_FIXTURE
          </span>
          <span
            data-testid="visual-state-badge"
            className={`cz-motion-state inline-flex min-h-8 items-center rounded-md border px-2.5 text-xs font-extrabold ${stateBadgeStyle}`}
          >
            {STATE_LABELS[visualState]}
          </span>
          {reducedMotion && (
            <span
              data-testid="reduced-motion-state-badge"
              className="inline-flex min-h-8 items-center rounded-md border border-[var(--accent-gold)]/60 bg-[var(--surface)] px-2 text-[11px] font-bold text-[var(--accent-gold)]"
            >
              Movimento Reduzido: Ativo
            </span>
          )}
          {consumerState && (
            <span
              data-testid="sdk-runtime-badge"
              className="inline-flex min-h-8 items-center rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-[11px] font-semibold text-[var(--muted-foreground)]"
            >
              SDK:{consumerState}
              {resourceStats
                ? ` · T:${resourceStats.primaryAdapter.activeTickers} N:${resourceStats.primaryAdapter.activeNodes}`
                : ""}
            </span>
          )}
        </div>
      </div>

      {/* Barra de Acessibilidade, Som e Tela Cheia (>= 44px) */}
      <div
        role="toolbar"
        aria-label="Preferências de apresentação"
        className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5"
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="toggle-sound-btn"
            aria-pressed={soundEnabled}
            onClick={onToggleSound}
            className="cz-motion-interactive inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)] sm:text-sm"
          >
            {soundEnabled ? (
              <Volume2 aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
            ) : (
              <VolumeX aria-hidden="true" className="h-4 w-4 text-[var(--muted-foreground)]" />
            )}
            <span>{soundEnabled ? "Som: Ligado" : "Som: Desligado"}</span>
          </button>

          {soundEnabled && (
            <label className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-semibold text-[var(--foreground)]">
              <span>Volume</span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.1}
                value={soundVolume}
                onChange={(e) => onChangeVolume(Number(e.target.value))}
                className="h-6 w-20 accent-[var(--primary)]"
              />
            </label>
          )}

          <button
            type="button"
            data-testid="toggle-reduced-motion-btn"
            aria-pressed={reducedMotion}
            onClick={onToggleReducedMotion}
            className="cz-motion-interactive inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)] sm:text-sm"
          >
            <Sparkles aria-hidden="true" className="h-4 w-4 text-[var(--accent-gold)]" />
            <span>{reducedMotion ? "Movimento Reduzido: Ativo" : "Movimento Reduzido"}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="toggle-fallback-btn"
            aria-pressed={fallbackActive}
            onClick={onToggleFallback}
            className="cz-motion-interactive inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)] sm:text-sm"
          >
            <Eye aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
            <span>{fallbackActive ? "Fallback: Ativo" : "Modo Fallback"}</span>
          </button>

          <button
            type="button"
            data-testid="toggle-fullscreen-btn"
            aria-pressed={isFullscreen}
            onClick={handleToggleFullscreen}
            className="cz-motion-interactive inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)] sm:text-sm"
          >
            {isFullscreen ? (
              <Minimize2 aria-hidden="true" className="h-4 w-4" />
            ) : (
              <Maximize2 aria-hidden="true" className="h-4 w-4" />
            )}
            <span>{isFullscreen ? "Sair da Tela Cheia" : "Tela Cheia"}</span>
          </button>
        </div>
      </div>

      {/* Grid Responsivo Palco + Controles */}
      <div className="cz-stage-grid grid gap-4 lg:grid-cols-[1.2fr_1fr] lg:items-start">
        <div className="cz-stage-visual-col space-y-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3 shadow-[var(--elev-2)] sm:p-5">
            {fallbackActive && (
              <div
                data-testid="fallback-active-notice"
                className="mb-3 rounded-lg border border-[var(--accent-gold)]/50 bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--foreground)]"
              >
                Visualização em modo fallback acessível (
                {fallbackReason === "webgl_context_lost"
                  ? "recuperado após perda de contexto WebGL"
                  : fallbackReason === "webgl_unavailable"
                    ? "WebGL indisponível"
                    : fallbackReason === "asset_load_error"
                      ? "recuperado após falha no carregamento de assets"
                      : "alternado manualmente"}
                ). O resultado da fixture permanece idêntico.
              </div>
            )}

            {visualState === "ERROR" && errorMessage ? (
              <div
                data-testid="stage-error-panel"
                role="alert"
                className="space-y-3 rounded-xl border border-rose-500/60 bg-rose-500/10 p-4 text-sm text-[var(--foreground)]"
              >
                <p className="font-bold">Execução bloqueada em modo fail-closed:</p>
                <p className="text-xs text-[var(--muted-foreground)]">{errorMessage}</p>
                <button
                  type="button"
                  data-testid="recover-error-btn"
                  onClick={onRecoverError}
                  className="inline-flex min-h-11 items-center rounded-lg bg-[var(--primary)] px-4 text-xs font-bold text-[var(--primary-foreground)]"
                >
                  Restaurar fixture validada
                </button>
              </div>
            ) : (
              <RendererErrorBoundary fallback={fallbackSlot}>
                {fallbackActive ? fallbackSlot : stageSlot}
              </RendererErrorBoundary>
            )}
          </div>

          {explanationSlot}
        </div>

        <div className="cz-stage-controls-col space-y-4">
          {controlsSlot}
          {stateLabSlot}
        </div>
      </div>

      {/* Anúncio acessível único para leitores de tela */}
      <div
        data-testid="stage-aria-live"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {ariaAnnouncement}
      </div>
        </>
      )}
    </section>
  );
}
