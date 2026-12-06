"use client";

import { BookOpen, CheckCircle2, RefreshCw } from "lucide-react";
import { CATALOG_V1_MODELS } from "@/lib/presentation/catalog-v1";
import type { EventBookV1, VisualPresentationState } from "@/lib/presentation/event-book-types";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";

export interface EmeraldReplayAndExplanationProps {
  book: EventBookV1;
  visualState: VisualPresentationState;
  activeOpSeq: number;
  revealed: boolean;
  replayCount: number;
  playerMode?: boolean;
  onReplay: () => void;
}

const OP_LABELS_PT: Record<EventBookV1["ops"][number]["kind"], string> = {
  stage_prepare: "0 · stage_prepare (Preparar cena)",
  motion_start: "1 · motion_start (Executar movimento)",
  reveal_result: "2 · reveal_result (Revelar fixture)",
  highlight_outcome: "3 · highlight_outcome (Destacar regra)",
  payout_banner: "4 · payout_banner (Resumo sintético)",
  round_complete: "5 · round_complete (Encerramento)",
};

export function EmeraldReplayAndExplanation({
  book,
  visualState,
  activeOpSeq,
  revealed,
  replayCount,
  playerMode = false,
  onReplay,
}: EmeraldReplayAndExplanationProps) {
  const spec = CATALOG_V1_MODELS[book.model.model_id];
  const summary = book.authoritative_summary;
  const canReplay = visualState === "COMPLETED" || visualState === "CANCELLED";
  const showOutcome = revealed && (visualState === "REVEALING" || visualState === "COMPLETED");
  const isInFlight = visualState === "PREPARING" || visualState === "PLAYING" || visualState === "PAUSED";

  if (playerMode) {
    return (
      <div className="space-y-3">
        <section
          data-testid="outcome-and-replay-panel"
          aria-label="Resultado da demonstração"
          className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5 shadow-[var(--elev-1)] sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-[var(--font-display)] text-sm font-extrabold text-[var(--foreground)] sm:text-base">
                Resultado
              </h2>
              <strong
                data-testid="presented-outcome-value"
                data-copyable="true"
                className="mt-0.5 block min-h-[20px] select-text text-sm font-extrabold text-[var(--foreground)]"
              >
                {showOutcome ? `${summary.value} (${summary.label})` : isInFlight ? "Em apresentação..." : "Aguardando execução"}
              </strong>
            </div>

            <button
              type="button"
              data-testid="replay-result-btn"
              disabled={!canReplay}
              onClick={onReplay}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-3.5 text-xs font-extrabold text-[var(--foreground)] hover:border-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>Reproduzir</span>
            </button>
          </div>

          <p className="mt-2 text-xs text-[var(--muted-foreground)]">
            Proveniência: <span className="font-semibold text-[var(--foreground)]">DATA_SOURCE = SYNTHETIC_FIXTURE</span> · Créditos fictícios FCRED (sem dinheiro real).
          </p>
        </section>

        <details
          data-testid="math-and-eventbook-panel"
          className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5 shadow-[var(--elev-1)]"
        >
          <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-xs font-bold text-[var(--foreground)]">
            <span className="inline-flex items-center gap-2">
              <BookOpen aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
              <span>Detalhes matemáticos e sequência EventBook v1</span>
            </span>
          </summary>
          <div className="mt-2 space-y-2 border-t border-[var(--border)] pt-2.5 text-xs text-[var(--muted-foreground)]">
            <p>
              {spec.distributionSummary} Probabilidade elementar:{" "}
              <strong className="text-[var(--foreground)]">{spec.atomProbability}</strong> · RTP documentado:{" "}
              <strong className="text-[var(--foreground)]">{spec.rtpLabel}</strong> · Replays nesta sessão:{" "}
              <strong className="text-[var(--foreground)]">{replayCount}</strong>.
            </p>
            <ol data-testid="eventbook-ops-timeline" className="grid gap-1.5 sm:grid-cols-2">
              {book.ops.map((op) => (
                <li key={op.seq} data-op-seq={op.seq} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-semibold text-[var(--foreground)]">
                  {OP_LABELS_PT[op.kind]}
                </li>
              ))}
            </ol>
          </div>
        </details>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Resultado Apresentado + Replay Idempotente */}
      <section
        data-testid="outcome-and-replay-panel"
        aria-label="Resultado apresentado e replay determinístico"
        className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--elev-1)] sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-[var(--font-display)] text-base font-extrabold text-[var(--foreground)]">
              Resultado Apresentado
            </h2>
            <p className="text-xs text-[var(--muted-foreground)]">
              DATA_SOURCE = SYNTHETIC_FIXTURE · round_id:{" "}
              <code data-copyable="true" className="select-text font-mono text-[11px] text-[var(--foreground)]">{summary.round_id}</code>
            </p>
          </div>

          <button
            type="button"
            data-testid="replay-result-btn"
            disabled={!canReplay}
            onClick={onReplay}
            className="cz-motion-interactive inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-3.5 text-xs font-extrabold text-[var(--foreground)] hover:border-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 text-[var(--primary)]" />
            <span>Reproduzir resultado (Replay)</span>
          </button>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
            <span className="block text-[11px] font-bold uppercase tracking-[0.04em] text-[var(--muted-foreground)]">
              Desfecho
            </span>
            <strong
              data-testid="presented-outcome-value"
              data-copyable="true"
              className="mt-1 block min-h-[24px] select-text text-sm font-extrabold text-[var(--foreground)]"
            >
              {showOutcome ? `${summary.value} (${summary.label})` : isInFlight ? "Em apresentação..." : "Aguardando exibição"}
            </strong>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
            <span className="block text-[11px] font-bold uppercase tracking-[0.04em] text-[var(--muted-foreground)]">
              Multiplicador Racional
            </span>
            <strong className="mt-1 block min-h-[24px] text-sm font-extrabold text-[var(--accent-gold)]">
              {showOutcome ? `${summary.multiplier_rational} (${summary.multiplier_num}/${summary.multiplier_den})` : "—"}
            </strong>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
            <span className="block text-[11px] font-bold uppercase tracking-[0.04em] text-[var(--muted-foreground)]">
              Referência Sintética
            </span>
            <strong className="mt-1 block min-h-[24px] text-sm font-extrabold text-[var(--foreground)]">
              {showOutcome
                ? `${formatFcredMinor(summary.stake_minor)} → ${formatFcredMinor(summary.payout_minor)}`
                : formatFcredMinor(summary.stake_minor)}
            </strong>
          </div>
        </div>

        <p
          data-testid="replay-counter-note"
          className="mt-2.5 text-xs font-medium text-[var(--muted-foreground)]"
        >
          Replays nesta sessão:{" "}
          <strong className="text-[var(--foreground)]">{replayCount}</strong> · Replay reproduz o mesmo{" "}
          <code className="font-mono text-[11px]">book_id</code> (<code className="font-mono text-[11px]">{book.book_id}</code>)
          sem alterar matemática nem criar nova execução.
        </p>
      </section>

      {/* Explicação Matemática + Sequência EventBook v1 */}
      <section
        data-testid="math-and-eventbook-panel"
        aria-label="Explicação matemática e linha do tempo EventBook"
        className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--elev-1)] sm:p-5"
      >
        <div className="mb-3 flex items-center gap-2">
          <BookOpen aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
          <h2 className="font-[var(--font-display)] text-base font-extrabold text-[var(--foreground)]">
            Explicação Matemática e Sequência EventBook v1
          </h2>
        </div>

        <p className="text-xs leading-relaxed text-[var(--muted-foreground)] sm:text-sm">
          {spec.distributionSummary} Probabilidade elementar:{" "}
          <strong className="text-[var(--foreground)]">{spec.atomProbability}</strong> · RTP documentado:{" "}
          <strong className="text-[var(--foreground)]">{spec.rtpLabel}</strong>.
        </p>

        <ol
          data-testid="eventbook-ops-timeline"
          className="mt-3 grid gap-1.5 sm:grid-cols-2"
        >
          {book.ops.map((op) => {
            const done = revealed ? op.seq <= activeOpSeq : op.seq < activeOpSeq;
            const current = activeOpSeq === op.seq && (visualState === "PLAYING" || visualState === "PREPARING" || visualState === "REVEALING");

            return (
              <li
                key={op.seq}
                data-op-seq={op.seq}
                data-op-state={current ? "active" : done ? "done" : "pending"}
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold ${
                  current
                    ? "border-[var(--accent-gold)] bg-[var(--surface)] text-[var(--accent-gold)]"
                    : done
                      ? "border-[var(--primary)]/50 bg-[var(--surface)] text-[var(--foreground)]"
                      : "border-[var(--border)] bg-[var(--popover)] text-[var(--muted-foreground)]"
                }`}
              >
                <CheckCircle2
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 shrink-0 ${
                    done || current ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"
                  }`}
                />
                <span className="truncate">{OP_LABELS_PT[op.kind]}</span>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
