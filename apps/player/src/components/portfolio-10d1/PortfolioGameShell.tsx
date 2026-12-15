"use client";

import Link from "next/link";
import { useGameReturnHref } from "@/lib/navigation/use-game-return";
import { ArrowLeft, Info, Moon, Sun, Volume2, VolumeX, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { WinCelebrationOverlay } from "@/components/vfx/WinCelebrationOverlay";
import { useModalAccessibility } from "@/components/layout/mobile/useModalAccessibility";
import { useUiStore } from "@/stores/ui-store";
import {
  GameLiveFeedOverlay,
  GamePlayersBadge,
} from "@/components/game-social/GameLiveFeedOverlay";

export interface PortfolioGameShellProps {
  title: string;
  kindLabel: "Modelo V1 · SDK 0.2.0" | "Demonstração Visual Isolada";
  backHref?: string;
  backLabel?: string;
  rules: readonly string[];
  technicalStudioHref?: string;
  soundEnabled: boolean;
  onToggleSound: () => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  fallbackActive: boolean;
  onToggleFallback: () => void;
  outcomeText: string;
  outcomeTone?: "idle" | "active" | "win" | "neutral";
  balanceBarSlot?: ReactNode;
  winVfx?: {
    triggerKey: string | null;
    payoutMinor: number;
    multiplierRatio: number;
  };
  stageSlot: ReactNode;
  fallbackSlot: ReactNode;
  controlsSlot: ReactNode;
}

export function PortfolioGameShell({
  title,
  kindLabel,
  backHref,
  backLabel = "Catálogo",
  rules,
  technicalStudioHref,
  soundEnabled,
  onToggleSound,
  reducedMotion,
  onToggleReducedMotion,
  fallbackActive,
  onToggleFallback,
  outcomeText,
  outcomeTone = "idle",
  balanceBarSlot,
  winVfx,
  stageSlot,
  fallbackSlot,
  controlsSlot,
}: PortfolioGameShellProps) {
  const returnHref = useGameReturnHref();
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const [infoOpen, setInfoOpen] = useState(false);

  const infoTriggerRef = useRef<HTMLButtonElement | null>(null);
  const modalPanelRef = useRef<HTMLDivElement | null>(null);
  const modalCloseRef = useRef<HTMLButtonElement | null>(null);

  useModalAccessibility({
    open: infoOpen,
    panelRef: modalPanelRef,
    initialFocusRef: modalCloseRef,
    returnFocusRef: infoTriggerRef,
    inertTargetId: "portfolio-game-surface",
    autoCloseMinWidthPx: 99999,
    onClose: () => setInfoOpen(false),
  });

  const outcomeStyle =
    outcomeTone === "win"
      ? "border-[var(--primary)]/50 bg-[var(--primary)]/12 text-[var(--foreground)]"
      : outcomeTone === "active"
        ? "border-[var(--accent-gold)]/50 bg-[var(--surface)] text-[var(--accent-gold)]"
        : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]";

  return (
    <>
      <div
        id="portfolio-game-surface"
        data-testid="portfolio-game-shell"
        className="cz-mobile-surface cz-min-h-dvh flex flex-col overflow-x-clip bg-[var(--background)] text-[var(--foreground)]"
      >
        {/* Header compacto */}
        <header className="cz-pt-safe-compact sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--card)]/95 backdrop-blur">
          <div className="mx-auto flex h-[54px] max-w-[460px] items-center justify-between gap-2 px-3">
            <div className="flex min-w-0 items-center gap-2">
              <Link
                href={backHref ?? returnHref}
                data-testid="portfolio-back-link"
                aria-label={`Voltar para ${backLabel}`}
                className="inline-flex min-h-11 min-w-11 items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--popover)] px-2.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span className="hidden min-[380px]:inline">{backLabel}</span>
              </Link>
              <h1 className="truncate font-[var(--font-display)] text-base font-extrabold tracking-[-0.02em] sm:text-lg">
                {title}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <GamePlayersBadge gameKey={title} />
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)] hover:border-[var(--primary)]"
              >
                {theme === "dark" ? <Sun aria-hidden="true" className="h-4 w-4" /> : <Moon aria-hidden="true" className="h-4 w-4" />}
              </button>
              <button
                type="button"
                data-testid="portfolio-sound-btn"
                aria-pressed={soundEnabled}
                aria-label={soundEnabled ? "Silenciar áudio" : "Ativar áudio"}
                onClick={onToggleSound}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)] hover:border-[var(--primary)]"
              >
                {soundEnabled ? (
                  <Volume2 aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
                ) : (
                  <VolumeX aria-hidden="true" className="h-4 w-4 text-[var(--muted-foreground)]" />
                )}
              </button>
              <button
                ref={infoTriggerRef}
                type="button"
                data-testid="portfolio-info-btn"
                aria-label="Abrir regras e acessibilidade"
                aria-expanded={infoOpen}
                onClick={() => setInfoOpen(true)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)] hover:border-[var(--primary)]"
              >
                <Info aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Palco dominante sem painéis técnicos */}
        <main
          id="main-content"
          className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center gap-3 px-3 py-3 sm:px-4"
        >
          {balanceBarSlot}

          <section
            aria-label={`Palco visual ${title}`}
            className="relative w-full overflow-hidden rounded-2xl border border-[#34383E] bg-gradient-to-b from-[#1C1E21] to-[#121212] p-2.5 shadow-sm sm:p-4"
          >
            {winVfx && (
              <WinCelebrationOverlay
                triggerKey={winVfx.triggerKey}
                payoutMinor={winVfx.payoutMinor}
                multiplierRatio={winVfx.multiplierRatio}
                reducedMotion={reducedMotion}
              />
            )}
            <GameLiveFeedOverlay gameKey={title} />
            {fallbackActive ? fallbackSlot : stageSlot}
          </section>

          <div
            role="status"
            aria-live="polite"
            data-testid="portfolio-outcome-bar"
            className={`flex min-h-[46px] items-center justify-center rounded-xl border px-3.5 py-2 text-center text-sm font-bold ${outcomeStyle}`}
          >
            {outcomeText}
          </div>
        </main>

        {/* Deck de ação ergonômico na zona do polegar */}
        <footer className="cz-pb-safe sticky bottom-0 z-10 border-t border-[var(--border)] bg-[var(--card)]/95 backdrop-blur">
          <div className="mx-auto flex w-full max-w-[460px] items-center gap-2 px-3 py-2.5 sm:px-4">
            {controlsSlot}
          </div>
        </footer>
      </div>

      {/* Modal secundário para regras, acessibilidade e acesso opcional ao Estúdio Técnico */}
      {infoOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInfoOpen(false);
          }}
        >
          <div
            ref={modalPanelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="portfolio-info-title"
            data-testid="portfolio-info-modal"
            className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 text-[var(--foreground)] shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 id="portfolio-info-title" className="text-base font-extrabold">
                  {title}
                </h2>
                <p className="text-xs font-semibold text-[var(--accent-gold)]">{kindLabel}</p>
              </div>
              <button
                ref={modalCloseRef}
                type="button"
                aria-label="Fechar regras e opções"
                onClick={() => setInfoOpen(false)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--muted-foreground)]">
              Ambiente experimental local com créditos fictícios FCRED. Sem dinheiro real, apostas reais ou fluxo financeiro.
            </p>

            <ul className="mb-4 space-y-1.5 text-xs text-[var(--foreground)] sm:text-sm">
              {rules.map((rule) => (
                <li key={rule} className="flex items-start gap-2">
                  <span aria-hidden="true" className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--primary)]" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>

            <div className="space-y-2">
              <button
                type="button"
                data-testid="portfolio-reduced-motion-toggle"
                aria-pressed={reducedMotion}
                onClick={onToggleReducedMotion}
                className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-sm font-bold"
              >
                <span>Movimento Reduzido</span>
                <span className="text-xs text-[var(--accent-gold)]">{reducedMotion ? "Ativo" : "Desligado"}</span>
              </button>

              <button
                type="button"
                data-testid="portfolio-fallback-toggle"
                aria-pressed={fallbackActive}
                onClick={onToggleFallback}
                className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-sm font-bold"
              >
                <span>Modo Acessível (SVG/Texto)</span>
                <span className="text-xs text-[var(--accent-gold)]">{fallbackActive ? "Ativo" : "Desligado"}</span>
              </button>

              {technicalStudioHref && (
                <Link
                  href={technicalStudioHref}
                  data-testid="portfolio-studio-link"
                  className="flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-bold uppercase tracking-[0.04em] text-[var(--foreground)] hover:border-[var(--primary)]"
                >
                  Abrir Estúdio Técnico Completo
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
