"use client";

import { ChevronDown, ShieldAlert, Wrench } from "lucide-react";
import { useState } from "react";
import type { VisualPresentationState } from "@/lib/presentation/event-book-types";
import type { ConsumerResourceStats, ConsumerState } from "@/lib/presentation/sdk-bridge";

export interface EmeraldStateLabProps {
  visualState: VisualPresentationState;
  fallbackActive: boolean;
  onPreviewState: (state: VisualPresentationState) => void;
  onSimulateContextLoss: () => void;
  onSimulateInvalidPayload: () => void;
  onSimulateAssetFailure?: () => void;
  consumerState?: ConsumerState;
  resourceStats?: ConsumerResourceStats | null;
}

const ALL_STATES: readonly VisualPresentationState[] = [
  "IDLE",
  "PREPARING",
  "PLAYING",
  "REVEALING",
  "COMPLETED",
  "PAUSED",
  "CANCELLED",
  "ERROR",
];

export function EmeraldStateLab({
  visualState,
  fallbackActive,
  onPreviewState,
  onSimulateContextLoss,
  onSimulateInvalidPayload,
  onSimulateAssetFailure,
  consumerState,
  resourceStats,
}: EmeraldStateLabProps) {
  const [open, setOpen] = useState(false);

  return (
    <section
      data-testid="renderer-state-lab"
      aria-label="Inspeção isolada de estados do renderer"
      className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--elev-1)]"
    >
      <button
        type="button"
        data-testid="toggle-state-lab-btn"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-extrabold text-[var(--foreground)]"
      >
        <span className="inline-flex items-center gap-1.5">
          <Wrench aria-hidden="true" className="h-4 w-4 text-[var(--accent-gold)]" />
          <span>Estados do Renderer (8) &amp; Recuperação</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="cz-motion-expand mt-3 space-y-3">
          <p className="text-xs text-[var(--muted-foreground)]">
            Estados pertencem exclusivamente à interface visual e nunca alteram o resultado confirmado da fixture.
          </p>

          <div role="group" aria-label="Selecionar estado visual isolado" className="grid grid-cols-2 gap-1.5">
            {ALL_STATES.map((st) => {
              const active = st === visualState;
              return (
                <button
                  key={st}
                  type="button"
                  data-testid={`state-pill-${st}`}
                  aria-pressed={active}
                  onClick={() => onPreviewState(st)}
                  className={`min-h-11 rounded-lg border px-2 text-xs font-bold ${
                    active
                      ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)] hover:border-[var(--primary)]"
                  }`}
                >
                  {st}
                </button>
              );
            })}
          </div>

          {(consumerState || resourceStats) && (
            <p data-testid="state-lab-resource-stats" className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--muted-foreground)]">
              consumer={consumerState ?? "-"} · nodes={resourceStats?.primaryAdapter.activeNodes ?? 0} · textures=
              {resourceStats?.primaryAdapter.activeTextures ?? 0} · tickers={resourceStats?.primaryAdapter.activeTickers ?? 0} · timers={resourceStats?.activeTimers ?? 0}
            </p>
          )}

          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              data-testid="simulate-webgl-loss-btn"
              onClick={onSimulateContextLoss}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--foreground)] hover:border-[var(--accent-gold)]"
            >
              <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
              <span>{fallbackActive ? "Perda WebGL Ativa" : "Simular Perda WebGL"}</span>
            </button>

            <button
              type="button"
              data-testid="simulate-invalid-payload-btn"
              onClick={onSimulateInvalidPayload}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-rose-500/60 bg-rose-500/10 px-3 text-xs font-bold text-[var(--foreground)] hover:bg-rose-500/20"
            >
              <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5 text-rose-500" />
              <span>Simular Payload Inválido</span>
            </button>

            {onSimulateAssetFailure && (
              <button
                type="button"
                data-testid="simulate-asset-failure-btn"
                onClick={onSimulateAssetFailure}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--foreground)] hover:border-[var(--accent-gold)] sm:col-span-2"
              >
                <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                <span>Simular Falha de Assets</span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
