"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";
import { Select } from "@/components/ui/FormFields";
import { detectWebGlSupport } from "@/lib/renderer/pixi-lifecycle";
import {
  DEMO_SCENARIOS_BY_MODEL,
  type AuthoritativePresentationOutcome,
  type PresentationPhase,
} from "@/lib/renderer/types";
import { useUiStore } from "@/stores/ui-store";
import { CoinFlipRenderer } from "./CoinFlipRenderer";
import { DiceRenderer } from "./DiceRenderer";
import { RendererErrorBoundary } from "./RendererErrorBoundary";
import { RouletteRenderer } from "./RouletteRenderer";
import { SlotsReelRenderer } from "./SlotsReelRenderer";

const PixiRouletteCanvas = dynamic(
  () => import("./PixiRouletteCanvas").then((mod) => mod.PixiRouletteCanvas),
  { ssr: false },
);

const PixiSlotsCanvas = dynamic(
  () => import("./PixiSlotsCanvas").then((mod) => mod.PixiSlotsCanvas),
  { ssr: false },
);

const emptySubscribe = () => () => {};
function getClientWebGlSnapshot() {
  return detectWebGlSupport();
}
function getServerWebGlSnapshot() {
  return false;
}

export function PresentationStage({
  modelId,
  engineAuthoritative,
}: {
  modelId: AuthoritativePresentationOutcome["modelId"];
  engineAuthoritative: boolean;
}) {
  const scenarios = DEMO_SCENARIOS_BY_MODEL[modelId] ?? DEMO_SCENARIOS_BY_MODEL.dice;
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [phase, setPhase] = useState<PresentationPhase>("IDLE");
  const [preferWebGl, setPreferWebGl] = useState(true);
  const [maxFps, setMaxFps] = useState<30 | 60>(60);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const reducedMotionOverride = useUiStore((s) => s.prefersReducedMotionOverride);
  const setReducedMotionOverride = useUiStore((s) => s.setReducedMotionOverride);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const webGlAvailable = useSyncExternalStore(
    emptySubscribe,
    getClientWebGlSnapshot,
    getServerWebGlSnapshot,
  );

  const selected = scenarios[scenarioIdx] ?? scenarios[0];
  const supportsPixiModel = selected.modelId === "roulette_eu" || selected.modelId === "slots_3x1";
  const activePixi =
    supportsPixiModel && preferWebGl && webGlAvailable && !reducedMotionOverride && !fallbackReason;

  const handleFallbackToSvg = useCallback((reason: string) => {
    setFallbackReason(reason);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function triggerTransition(nextIndex: number) {
    if (timerRef.current) clearTimeout(timerRef.current);
    setScenarioIdx(nextIndex);
    if (reducedMotionOverride) {
      setPhase("SETTLED");
      return;
    }
    setPhase("TRANSITIONING");
    timerRef.current = setTimeout(() => {
      setPhase("SETTLED");
    }, 320);
  }

  const svgStage =
    selected.modelId === "dice" ? (
      <DiceRenderer face={selected.face ?? 1} phase={phase} reducedMotion={reducedMotionOverride} />
    ) : selected.modelId === "coinflip" ? (
      <CoinFlipRenderer side={selected.side ?? "CARA"} phase={phase} reducedMotion={reducedMotionOverride} />
    ) : selected.modelId === "roulette_eu" ? (
      <RouletteRenderer pocket={selected.pocket ?? 0} phase={phase} reducedMotion={reducedMotionOverride} />
    ) : (
      <SlotsReelRenderer
        symbols={selected.symbols ?? ["CHERRY", "CHERRY", "CHERRY"]}
        phase={phase}
        reducedMotion={reducedMotionOverride}
      />
    );

  return (
    <Card>
      <CardHeader
        title="POC Visual Desacoplada (Somente Apresentação)"
        subtitle="O renderer apenas reflete o desfecho informado, sem alterar probabilidades nem simular quase-vitórias."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={activePixi ? "primary" : "neutral"}>
              {activePixi ? `PixiJS v8 WebGL (${maxFps} FPS)` : "SVG Acessível"}
            </Badge>
            <ConnectivityBadge status={engineAuthoritative ? "OBSERVED_LIVE" : "DOCUMENTED_FIXTURE"} />
          </div>
        }
      />

      {!engineAuthoritative ? (
        <AlertBanner
          kind="warning"
          title="Game Engine offline — exibindo cenários fixos de demonstração (não autoritativo)"
          detail="Estes exemplos são determinísticos e estáticos para inspeção visual e de acessibilidade; nenhum resultado é sorteado no navegador."
          className="mb-4"
        />
      ) : null}

      {fallbackReason ? (
        <AlertBanner
          kind="warning"
          title="Fallback automático para SVG acessível"
          detail={fallbackReason}
          className="mb-4"
        />
      ) : null}

      <div className="grid gap-6 md:grid-cols-2 md:items-center">
        <div
          className="flex min-h-60 flex-col items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--background)] p-6"
          data-testid="presentation-stage-surface"
        >
          {activePixi ? (
            <RendererErrorBoundary fallback={svgStage}>
              {selected.modelId === "roulette_eu" ? (
                <PixiRouletteCanvas
                  pocket={selected.pocket ?? 0}
                  phase={phase}
                  maxFps={maxFps}
                  reducedMotion={reducedMotionOverride}
                  onFallbackToSvg={handleFallbackToSvg}
                />
              ) : (
                <PixiSlotsCanvas
                  symbols={selected.symbols ?? ["CHERRY", "CHERRY", "CHERRY"]}
                  phase={phase}
                  maxFps={maxFps}
                  reducedMotion={reducedMotionOverride}
                  onFallbackToSvg={handleFallbackToSvg}
                />
              )}
            </RendererErrorBoundary>
          ) : (
            svgStage
          )}
        </div>

        <div className="space-y-4">
          <Select
            label="Cenário de resultado para apresentação"
            value={String(scenarioIdx)}
            onChange={(e) => triggerTransition(Number(e.target.value))}
          >
            {scenarios.map((sc, idx) => (
              <option key={sc.label} value={idx}>
                {sc.label} ({sc.won ? "Premiado" : "Sem prêmio"})
              </option>
            ))}
          </Select>

          <div className="flex flex-wrap gap-3">
            <Button onClick={() => triggerTransition(scenarioIdx)}>Reproduzir transição de estado</Button>
            <Button
              variant="secondary"
              aria-pressed={reducedMotionOverride}
              onClick={() => setReducedMotionOverride(!reducedMotionOverride)}
            >
              {reducedMotionOverride ? "Movimento reduzido: ATIVO" : "Simular prefers-reduced-motion"}
            </Button>
            {supportsPixiModel ? (
              <>
                <Button
                  variant="secondary"
                  aria-pressed={preferWebGl && !fallbackReason}
                  onClick={() => {
                    setFallbackReason(null);
                    setPreferWebGl((prev) => !prev);
                  }}
                >
                  {preferWebGl && !fallbackReason ? "Alternar para SVG" : "Usar PixiJS WebGL"}
                </Button>
                <Button
                  variant="ghost"
                  aria-pressed={maxFps === 30}
                  onClick={() => setMaxFps((prev) => (prev === 60 ? 30 : 60))}
                >
                  Limite: {maxFps} FPS
                </Button>
              </>
            ) : null}
          </div>

          <p role="status" aria-live="polite" className="font-mono text-xs text-[var(--muted-foreground)]">
            Estado: {phase} · Desfecho: {selected.label} · Modo visual:{" "}
            {reducedMotionOverride ? "instantâneo" : activePixi ? "PixiJS WebGL" : "animado"}
          </p>
        </div>
      </div>
    </Card>
  );
}
