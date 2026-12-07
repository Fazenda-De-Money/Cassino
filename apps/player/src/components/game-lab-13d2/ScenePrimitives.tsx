"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Info, Moon, Volume2, VolumeX } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { AnimatedFcredCounter } from "@/components/poc-13d1/AnimatedFcredCounter";
import { NeutralResultOverlay } from "@/components/poc-13d1/NeutralResultOverlay";
import { EmeraldSlotsSvg } from "@/components/presentation-05d/models/EmeraldSlotsSvg";
import type { OriginalFortuneDemoSpec } from "@/lib/game-lab-13d2/fixture-provider";
import type { HighlightOutcomeOp, SlotSymbol, VisualPresentationState } from "@/lib/presentation/event-book-types";
import type { FallbackReason } from "@/lib/presentation/use-presentation-controller";
import { useUiStore } from "@/stores/ui-store";

const LazyEmeraldSlotsStage = dynamic(
  () => import("@/components/presentation-05d/models/EmeraldSlotsStage").then((m) => m.EmeraldSlotsStage),
  { ssr: false, loading: () => <div className="h-[190px] animate-pulse rounded-xl bg-[var(--surface)]" /> },
);

const PHASE_LABELS: Record<VisualPresentationState, string> = {
  IDLE: "Pronto",
  PREPARING: "Preparando",
  PLAYING: "Em giro",
  REVEALING: "Revelando",
  COMPLETED: "Concluído",
  PAUSED: "Pausado",
  CANCELLED: "Cancelado",
  ERROR: "Recuperando",
};

export interface SpriteRendererProps {
  jpgSrc: string;
  webpSrc: string;
  avifSrc: string;
  alt: string;
  className?: string;
}

export function SpriteRenderer({ jpgSrc, webpSrc, avifSrc, alt, className }: SpriteRendererProps) {
  return (
    <picture>
      <source type="image/avif" srcSet={avifSrc} />
      <source type="image/webp" srcSet={webpSrc} />
      <img src={jpgSrc} alt={alt} width={384} height={384} className={className ?? "h-full w-full object-cover"} />
    </picture>
  );
}

export interface MascotRendererProps {
  spec: OriginalFortuneDemoSpec;
  visualState: VisualPresentationState;
  scenarioLabel: string;
  reducedMotion: boolean;
}

export function MascotRenderer({ spec, visualState, scenarioLabel, reducedMotion }: MascotRendererProps) {
  const isMoving = visualState === "PLAYING" || visualState === "PREPARING" || visualState === "REVEALING";

  return (
    <div
      data-testid="lab-mascot-renderer"
      style={{ backgroundImage: `${spec.glowStyle}, linear-gradient(180deg, #0d1c17 0%, #101822 55%, #131720 100%)` }}
      className="relative mx-auto flex w-full items-center justify-between gap-3 rounded-t-2xl border-b border-[var(--accent-gold)]/35 px-3 py-2.5"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div
          className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border-2 border-[var(--accent-gold)]/75 bg-[#0d1514] shadow-md sm:h-20 sm:w-20 ${
            reducedMotion ? "" : "transition-transform duration-300"
          } ${isMoving && !reducedMotion ? "-translate-y-0.5 scale-[1.03]" : ""}`}
        >
          <SpriteRenderer jpgSrc={spec.jpgSrc} webpSrc={spec.webpSrc} avifSrc={spec.avifSrc} alt={spec.mascotAlt} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs font-extrabold tracking-[0.01em] text-[#f8fafc] sm:text-sm">
            {spec.mascotName}
          </p>
          <p className="truncate text-[11px] font-semibold text-[#cbd5e1]">{scenarioLabel}</p>
        </div>
      </div>

      <span
        data-testid="lab-mascot-phase"
        className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${
          isMoving
            ? "border-[#e5b54d]/70 bg-[#2a210f] text-[#f7e2a8]"
            : visualState === "COMPLETED"
              ? spec.accentClass
              : "border-white/15 bg-[#181e29] text-[#e2e8f0]"
        }`}
      >
        {PHASE_LABELS[visualState]}
      </span>
    </div>
  );
}

export interface ReelRendererProps {
  symbols: readonly [SlotSymbol, SlotSymbol, SlotSymbol];
  targets: HighlightOutcomeOp["targets"];
  ruleId: string;
  won: boolean;
  visualState: VisualPresentationState;
  progress: number;
  subscribeProgress: (cb: (p: number) => void) => () => void;
  reducedMotion: boolean;
  accessibleText: string;
  useFallback: boolean;
  onFallbackRequired: (reason: Exclude<FallbackReason, null>) => void;
  onGpuStats: (textures: number, tickers: number) => void;
}

export function ReelRenderer(props: ReelRendererProps) {
  const { useFallback, ...shared } = props;
  if (useFallback) {
    return (
      <EmeraldSlotsSvg
        symbols={shared.symbols}
        targets={shared.targets}
        ruleId={shared.ruleId}
        won={shared.won}
        visualState={shared.visualState}
        progress={shared.progress}
        subscribeProgress={shared.subscribeProgress}
        reducedMotion={shared.reducedMotion}
        accessibleText={shared.accessibleText}
      />
    );
  }
  return <LazyEmeraldSlotsStage {...shared} useFallback={false} onFallbackRequired={shared.onFallbackRequired} onGpuStats={shared.onGpuStats} />;
}

export const NumericDisplay = AnimatedFcredCounter;
export const AccessibleResultDialog = NeutralResultOverlay;

export function SceneCompositor({
  mascotSlot,
  stageSlot,
  statusSlot,
  countersSlot,
}: {
  mascotSlot: ReactNode;
  stageSlot: ReactNode;
  statusSlot: ReactNode;
  countersSlot: ReactNode;
}) {
  return (
    <main
      data-testid="lab-scene-compositor"
      className="mx-auto flex w-full max-w-[520px] flex-1 flex-col justify-center gap-2.5 px-3 py-3"
    >
      <section aria-label="Palco composto" className="w-full overflow-hidden rounded-2xl border border-[var(--accent-gold)]/45 bg-[var(--card)] shadow-md">
        {mascotSlot}
        <div className="p-2.5 sm:p-3.5">{stageSlot}</div>
      </section>
      {statusSlot}
      {countersSlot}
    </main>
  );
}

export function ResponsiveStage({
  surfaceId,
  title,
  backHref,
  backLabel,
  soundEnabled,
  onToggleSound,
  infoOpen,
  onOpenInfo,
  infoTriggerRef,
  footerSlot,
  children,
}: {
  surfaceId: string;
  title: string;
  backHref: string;
  backLabel: string;
  soundEnabled: boolean;
  onToggleSound: () => void;
  infoOpen: boolean;
  onOpenInfo: () => void;
  infoTriggerRef: RefObject<HTMLButtonElement | null>;
  footerSlot: ReactNode;
  children: ReactNode;
}) {
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);

  return (
    <div id={surfaceId} data-testid="lab-responsive-stage" className="cz-mobile-surface cz-min-h-dvh flex flex-col overflow-x-clip bg-[var(--background)] text-[var(--foreground)]">
      <header className="cz-pt-safe-compact sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--card)]/95 backdrop-blur">
        <div className="mx-auto flex h-[54px] max-w-[680px] items-center justify-between gap-2 px-3">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href={backHref}
              data-testid="lab-back-link"
              className="inline-flex min-h-11 min-w-11 items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--popover)] px-2.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="hidden min-[380px]:inline">{backLabel}</span>
            </Link>
            <h1 className="truncate font-[var(--font-display)] text-sm font-extrabold tracking-[-0.02em] min-[420px]:text-base sm:text-lg">
              {title}
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
            >
              {theme === "dark" ? (
                <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-none stroke-current" strokeWidth="2">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                </svg>
              ) : (
                <Moon aria-hidden="true" className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              data-testid="lab-sound-btn"
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? "Silenciar áudio" : "Ativar áudio"}
              onClick={onToggleSound}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
            >
              {soundEnabled ? <Volume2 aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" /> : <VolumeX aria-hidden="true" className="h-4 w-4 text-[var(--muted-foreground)]" />}
            </button>
            <button
              ref={infoTriggerRef}
              type="button"
              data-testid="lab-info-btn"
              aria-label="Abrir regras e diagnóstico"
              aria-expanded={infoOpen}
              onClick={onOpenInfo}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
            >
              <Info aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>
      {children}
      <footer className="cz-pb-safe sticky bottom-0 z-10 border-t border-[var(--border)] bg-[var(--card)]/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[520px] items-center justify-between gap-3 px-3 py-2.5">{footerSlot}</div>
      </footer>
    </div>
  );
}
