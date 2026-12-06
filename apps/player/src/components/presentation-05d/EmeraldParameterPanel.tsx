"use client";

import { ChevronDown, Info, Pause, Play, Repeat, RotateCcw, SkipForward, XCircle } from "lucide-react";
import { useState } from "react";
import {
  CATALOG_V1_MODELS,
  type EducationalParamInput,
  type EducationalParamValidation,
} from "@/lib/presentation/catalog-v1";
import type { PresentationModelId, VisualPresentationState } from "@/lib/presentation/event-book-types";
import type { SyntheticFixtureEntry } from "@/lib/presentation/fixtures";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";

export interface EmeraldParameterPanelProps {
  modelId: PresentationModelId;
  fixtures: readonly SyntheticFixtureEntry[];
  selectedFixtureId: string;
  paramInput: EducationalParamInput;
  stakeRawInput: string;
  paramValidation: EducationalParamValidation;
  visualState: VisualPresentationState;
  playerMode?: boolean;
  onSelectModel: (modelId: PresentationModelId) => void;
  onSelectFixture: (fixtureId: string) => void;
  onChangeMode: (mode: string) => void;
  onChangeStakeRaw: (raw: string) => void;
  onChangeTargetRaw: (raw: string) => void;
  onChangeChoice: (choice: "CARA" | "COROA") => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onSkip: () => void;
  onCancel: () => void;
  onRestoreDefaults: () => void;
  onReplay?: () => void;
}

const MODEL_IDS: readonly PresentationModelId[] = ["roulette_eu", "slots_3x1", "dice", "coinflip", "plinko", "limbo"];

export function EmeraldParameterPanel({
  modelId,
  fixtures,
  selectedFixtureId,
  paramInput,
  stakeRawInput,
  paramValidation,
  visualState,
  playerMode = false,
  onSelectModel,
  onSelectFixture,
  onChangeMode,
  onChangeStakeRaw,
  onChangeTargetRaw,
  onChangeChoice,
  onStart,
  onPause,
  onResume,
  onSkip,
  onCancel,
  onRestoreDefaults,
  onReplay,
}: EmeraldParameterPanelProps) {
  const [rulesOpen, setRulesOpen] = useState(false);
  const spec = CATALOG_V1_MODELS[modelId];

  const isRunning = visualState === "PREPARING" || visualState === "PLAYING" || visualState === "REVEALING";
  const isBusy = isRunning || visualState === "PAUSED";
  const canStart = !isBusy && visualState !== "ERROR" && paramValidation.valid;
  const canPause = visualState === "PLAYING";
  const canResume = visualState === "PAUSED";
  const canSkip = isRunning || visualState === "PAUSED";
  const canCancel = visualState === "PREPARING" || visualState === "PLAYING" || visualState === "PAUSED";
  const canRestore = !isRunning;
  const canReplay = (visualState === "COMPLETED" || visualState === "CANCELLED") && Boolean(onReplay);

  if (playerMode) {
    return (
      <section
        data-testid="educational-parameter-panel"
        aria-label="Controles essenciais"
        className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5 shadow-[var(--elev-1)] sm:p-4"
      >
        <div className="space-y-3">
          {spec.requiresChoice ? (
            <div>
              <span className="mb-1 block text-xs font-bold text-[var(--foreground)]">Escolha uma face</span>
              <div className="grid grid-cols-2 gap-2">
                {spec.requiresChoice.map((c) => (
                  <button
                    key={c}
                    type="button"
                    data-testid={`param-choice-${c}`}
                    aria-pressed={paramInput.choice === c}
                    disabled={isBusy}
                    onClick={() => onChangeChoice(c)}
                    className={`min-h-11 rounded-lg border text-xs font-extrabold disabled:opacity-50 ${
                      paramInput.choice === c
                        ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-[var(--foreground)]">Condição</span>
              <select
                data-testid="param-mode-select"
                value={paramInput.mode}
                disabled={isBusy}
                onChange={(e) => onChangeMode(e.target.value)}
                className="min-h-11 w-full rounded-lg border border-[var(--input)] bg-[var(--popover)] px-3 text-base text-[var(--foreground)] disabled:opacity-50"
              >
                {spec.allowedModes.map((m) => (
                  <option key={m} value={m}>
                    {spec.modeLabels[m] ?? m}
                  </option>
                ))}
              </select>
            </label>
          )}

          {spec.requiresTargetInt && spec.requiresTargetInt.forModes.includes(paramInput.mode) && (
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-[var(--foreground)]">
                Alvo ({spec.requiresTargetInt.min} a {spec.requiresTargetInt.max})
              </span>
              <input
                data-testid="param-target-input"
                type="number"
                inputMode="numeric"
                min={spec.requiresTargetInt.min}
                max={spec.requiresTargetInt.max}
                value={paramInput.target ?? ""}
                disabled={isBusy}
                onChange={(e) => onChangeTargetRaw(e.target.value)}
                className="min-h-11 w-full rounded-lg border border-[var(--input)] bg-[var(--popover)] px-3 text-base text-[var(--foreground)] disabled:opacity-50"
              />
            </label>
          )}

          {!paramValidation.valid && (
            <div
              data-testid="param-validation-error"
              role="alert"
              className="rounded-lg border border-rose-500/70 bg-rose-500/10 px-3 py-2 text-xs font-bold text-[var(--foreground)]"
            >
              {paramValidation.errors[0]}
            </div>
          )}

          <button
            type="button"
            data-testid="start-demo-btn"
            disabled={!canStart}
            onClick={onStart}
            className="cz-motion-interactive cz-touch-control inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-extrabold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Play aria-hidden="true" className="h-4 w-4" />
            <span>{isRunning ? "Em execução..." : "Iniciar demonstração"}</span>
          </button>

          {isBusy && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="skip-result-btn"
                disabled={!canSkip}
                onClick={onSkip}
                className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-2 text-xs font-bold text-[var(--foreground)] disabled:opacity-45"
              >
                <SkipForward aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                <span>Mostrar resultado</span>
              </button>
              <button
                type="button"
                data-testid="cancel-demo-btn"
                disabled={!canCancel}
                onClick={onCancel}
                className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-2 text-xs font-bold text-[var(--foreground)] disabled:opacity-45"
              >
                <XCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                <span>Cancelar</span>
              </button>
            </div>
          )}

          <p className="text-[11px] font-medium text-[var(--muted-foreground)]">
            Créditos fictícios FCRED · Sem dinheiro real.
          </p>

          <details className="border-t border-[var(--border)] pt-2">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between text-xs font-bold text-[var(--foreground)]">
              <span>Regras, cenários e referência FCRED</span>
              <ChevronDown aria-hidden="true" className="h-4 w-4" />
            </summary>
            <div className="mt-2 space-y-3 text-xs text-[var(--muted-foreground)]">
              <p className="font-semibold text-[var(--foreground)]">{spec.distributionSummary}</p>
              <ul className="list-disc space-y-1 pl-4">
                {spec.rulesBulletPoints.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
              <label className="block">
                <span className="mb-1 block font-bold text-[var(--foreground)]">Referência fictícia (centavos FCRED)</span>
                <input
                  data-testid="param-stake-input"
                  type="number"
                  inputMode="numeric"
                  min={spec.stakeMinMinor}
                  max={spec.stakeMaxMinor}
                  step={spec.stakeStepMinor}
                  value={stakeRawInput}
                  disabled={isBusy}
                  onChange={(e) => onChangeStakeRaw(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-[var(--input)] bg-[var(--popover)] px-3 text-base text-[var(--foreground)] disabled:opacity-50"
                />
              </label>
              <div className="grid gap-1.5">
                {fixtures.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    data-testid={`select-fixture-${entry.id}`}
                    aria-pressed={entry.id === selectedFixtureId}
                    disabled={isBusy}
                    onClick={() => onSelectFixture(entry.id)}
                    className={`min-h-11 rounded-lg border px-3 py-1.5 text-left text-xs font-semibold ${
                      entry.id === selectedFixtureId
                        ? "border-[var(--accent-gold)] bg-[var(--surface)] text-[var(--foreground)]"
                        : "border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
                    }`}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                data-testid="restore-params-btn"
                disabled={!canRestore}
                onClick={onRestoreDefaults}
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-3 text-xs font-bold text-[var(--foreground)]"
              >
                <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Restaurar padrão</span>
              </button>
            </div>
          </details>
        </div>
      </section>
    );
  }

  return (
    <section
      data-testid="educational-parameter-panel"
      aria-label="Painel de parâmetros educacionais"
      className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--elev-1)] sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-[var(--font-display)] text-base font-extrabold text-[var(--foreground)] sm:text-lg">
          Parâmetros Educacionais
        </h2>
        <span className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-bold text-[var(--muted-foreground)]">
          CATALOG_V1 · v{spec.math_version}
        </span>
      </div>

      {/* Seletor de modelo */}
      <div className="mb-4">
        <span className="mb-1.5 block text-xs font-bold uppercase tracking-[0.04em] text-[var(--muted-foreground)]">
          Modelo de simulação
        </span>
        <div role="group" aria-label="Seleção de modelo" className="grid grid-cols-2 gap-2">
          {MODEL_IDS.map((id) => {
            const active = id === modelId;
            return (
              <button
                key={id}
                type="button"
                data-testid={`select-model-${id}`}
                aria-pressed={active}
                disabled={isBusy}
                onClick={() => onSelectModel(id)}
                className={`cz-motion-interactive inline-flex min-h-11 items-center justify-center rounded-lg border px-2.5 text-center text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
                  active
                    ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)] hover:border-[var(--primary)]"
                }`}
              >
                {CATALOG_V1_MODELS[id].title}
              </button>
            );
          })}
        </div>
      </div>

      {/* Seletor de Fixture Congelada */}
      <div className="mb-4">
        <span className="mb-1.5 block text-xs font-bold uppercase tracking-[0.04em] text-[var(--muted-foreground)]">
          Cenário da demonstração (fixture congelada)
        </span>
        <div role="group" aria-label="Seleção de cenário sintético" className="grid gap-2">
          {fixtures.map((entry) => {
            const active = entry.id === selectedFixtureId;
            return (
              <button
                key={entry.id}
                type="button"
                data-testid={`select-fixture-${entry.id}`}
                aria-pressed={active}
                disabled={isBusy}
                onClick={() => onSelectFixture(entry.id)}
                className={`cz-motion-interactive flex min-h-11 flex-col items-start justify-center rounded-lg border px-3 py-2 text-left disabled:cursor-not-allowed disabled:opacity-50 ${
                  active
                    ? "border-[var(--accent-gold)] bg-[var(--surface)] text-[var(--foreground)] ring-1 ring-[var(--accent-gold)]"
                    : "border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)] hover:border-[var(--primary)]"
                }`}
              >
                <span className="text-xs font-extrabold">{entry.label}</span>
                <span className="text-[11px] text-[var(--muted-foreground)]">{entry.description}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Condição / Modo permitido */}
      <div className="mb-3 space-y-3">
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-[var(--foreground)]">
            Condição permitida ({spec.allowedModes.length} no catálogo)
          </span>
          <select
            data-testid="param-mode-select"
            value={paramInput.mode}
            disabled={isBusy}
            onChange={(e) => onChangeMode(e.target.value)}
            className="min-h-11 w-full rounded-lg border border-[var(--input)] bg-[var(--popover)] px-3 text-base text-[var(--foreground)] disabled:opacity-50"
          >
            {spec.allowedModes.map((m) => (
              <option key={m} value={m}>
                {spec.modeLabels[m] ?? m}
              </option>
            ))}
          </select>
        </label>

        {spec.requiresTargetInt && spec.requiresTargetInt.forModes.includes(paramInput.mode) && (
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-[var(--foreground)]">
              Alvo inteiro ({spec.requiresTargetInt.min} a {spec.requiresTargetInt.max})
            </span>
            <input
              data-testid="param-target-input"
              type="number"
              inputMode="numeric"
              min={spec.requiresTargetInt.min}
              max={spec.requiresTargetInt.max}
              value={paramInput.target ?? ""}
              disabled={isBusy}
              onChange={(e) => onChangeTargetRaw(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-[var(--input)] bg-[var(--popover)] px-3 text-base text-[var(--foreground)] disabled:opacity-50"
            />
          </label>
        )}

        {spec.requiresChoice && (
          <div>
            <span className="mb-1 block text-xs font-bold text-[var(--foreground)]">Face de comparação</span>
            <div className="grid grid-cols-2 gap-2">
              {spec.requiresChoice.map((c) => (
                <button
                  key={c}
                  type="button"
                  data-testid={`param-choice-${c}`}
                  aria-pressed={paramInput.choice === c}
                  disabled={isBusy}
                  onClick={() => onChangeChoice(c)}
                  className={`min-h-11 rounded-lg border text-xs font-extrabold disabled:opacity-50 ${
                    paramInput.choice === c
                      ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Parâmetro fictício FCRED */}
        <label className="block">
          <span className="mb-1 flex items-center justify-between text-xs font-bold text-[var(--foreground)]">
            <span>Referência fictícia (centavos de FCRED)</span>
            <span className="text-[11px] font-semibold text-[var(--muted-foreground)]">
              {formatFcredMinor(spec.stakeMinMinor)} – {formatFcredMinor(spec.stakeMaxMinor)}
            </span>
          </span>
          <input
            data-testid="param-stake-input"
            type="number"
            inputMode="numeric"
            min={spec.stakeMinMinor}
            max={spec.stakeMaxMinor}
            step={spec.stakeStepMinor}
            value={stakeRawInput}
            disabled={isBusy}
            onChange={(e) => onChangeStakeRaw(e.target.value)}
            className="min-h-11 w-full rounded-lg border border-[var(--input)] bg-[var(--popover)] px-3 text-base text-[var(--foreground)] disabled:opacity-50"
          />
        </label>
      </div>

      {/* Feedback de validação inline */}
      {!paramValidation.valid && (
        <div
          data-testid="param-validation-error"
          role="alert"
          className="mb-3 rounded-lg border border-rose-500/70 bg-rose-500/10 px-3 py-2 text-xs font-bold text-[var(--foreground)]"
        >
          {paramValidation.errors[0]}
        </div>
      )}

      <p className="mb-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[11px] font-semibold text-[var(--muted-foreground)]">
        Parâmetro fictício FCRED · Sem movimentação de carteira · Valores inválidos bloqueiam o início.
      </p>

      {/* Botões de execução com bloqueio por estado */}
      <div className="space-y-2">
        <button
          type="button"
          data-testid="start-demo-btn"
          disabled={!canStart}
          onClick={onStart}
          className="cz-motion-interactive cz-touch-control inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-extrabold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Play aria-hidden="true" className="h-4 w-4" />
          <span>{isRunning ? "Apresentação em curso..." : "Iniciar demonstração"}</span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="pause-resume-btn"
            disabled={!canPause && !canResume}
            onClick={canResume ? onResume : onPause}
            className="cz-motion-interactive inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-2 text-[11px] font-bold leading-tight text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-45 sm:gap-1.5 sm:px-3 sm:text-xs"
          >
            {canResume ? <Play aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> : <Pause aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
            <span>{canResume ? "Retomar" : "Pausar"}</span>
          </button>

          <button
            type="button"
            data-testid="skip-result-btn"
            disabled={!canSkip}
            onClick={onSkip}
            className="cz-motion-interactive inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-2 text-[11px] font-bold leading-tight text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-45 sm:gap-1.5 sm:px-3 sm:text-xs"
          >
            <SkipForward aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span>Mostrar resultado</span>
          </button>

          <button
            type="button"
            data-testid="cancel-demo-btn"
            disabled={!canCancel}
            onClick={onCancel}
            className="cz-motion-interactive inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-2 py-1 text-center text-[11px] font-bold leading-tight text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-45 sm:gap-1.5 sm:px-3 sm:text-xs"
          >
            <XCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span>Cancelar apresentação</span>
          </button>

          <button
            type="button"
            data-testid="restore-params-btn"
            disabled={!canRestore}
            onClick={onRestoreDefaults}
            className="cz-motion-interactive inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-2 text-[11px] font-bold leading-tight text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-45 sm:gap-1.5 sm:px-3 sm:text-xs"
          >
            <RotateCcw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span>Restaurar</span>
          </button>
        </div>

        {onReplay && (
          <button
            type="button"
            data-testid="panel-replay-btn"
            disabled={!canReplay}
            onClick={onReplay}
            className="cz-motion-interactive cz-touch-control inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--primary)]/50 bg-[var(--surface)] px-3 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Repeat aria-hidden="true" className="h-3.5 w-3.5 text-[var(--primary)]" />
            <span>Replay da mesma fixture</span>
          </button>
        )}
      </div>

      {/* Distribuição e Regras (CATALOG_V1) */}
      <div className="mt-4 border-t border-[var(--border)] pt-3">
        <button
          type="button"
          data-testid="toggle-rules-btn"
          aria-expanded={rulesOpen}
          onClick={() => setRulesOpen((prev) => !prev)}
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--foreground)]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Info aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
            <span>Distribuição e Regras ({spec.title})</span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 transition-transform ${rulesOpen ? "rotate-180" : ""}`}
          />
        </button>

        {rulesOpen && (
          <div
            data-testid="catalog-rules-content"
            className="cz-motion-expand mt-2 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-xs text-[var(--muted-foreground)]"
          >
            <p className="font-semibold text-[var(--foreground)]">{spec.distributionSummary}</p>
            <p>
              Probabilidade elementar: <strong className="text-[var(--foreground)]">{spec.atomProbability}</strong> ·
              RTP teórico: <strong className="text-[var(--foreground)]">{spec.rtpLabel}</strong>
            </p>
            <ul className="list-disc space-y-1 pl-4">
              {spec.rulesBulletPoints.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
