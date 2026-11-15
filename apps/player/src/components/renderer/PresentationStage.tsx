"use client";

import { useEffect, useRef, useState } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";
import { Select } from "@/components/ui/FormFields";
import {
  DEMO_SCENARIOS_BY_MODEL,
  type AuthoritativePresentationOutcome,
  type PresentationPhase,
} from "@/lib/renderer/types";
import { useUiStore } from "@/stores/ui-store";
import { CoinFlipRenderer } from "./CoinFlipRenderer";
import { DiceRenderer } from "./DiceRenderer";
import { RouletteRenderer } from "./RouletteRenderer";
import { SlotsReelRenderer } from "./SlotsReelRenderer";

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
  const reducedMotionOverride = useUiStore((s) => s.prefersReducedMotionOverride);
  const setReducedMotionOverride = useUiStore((s) => s.setReducedMotionOverride);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selected = scenarios[scenarioIdx] ?? scenarios[0];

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

  return (
    <Card>
      <CardHeader
        title="POC Visual Desacoplada (Somente Apresentação)"
        subtitle="O renderer apenas reflete o desfecho informado, sem alterar probabilidades nem simular quase-vitórias."
        action={<ConnectivityBadge status={engineAuthoritative ? "OBSERVED_LIVE" : "DOCUMENTED_FIXTURE"} />}
      />

      {!engineAuthoritative ? (
        <AlertBanner
          kind="warning"
          title="Game Engine offline — exibindo cenários fixos de demonstração (não autoritativo)"
          detail="Estes exemplos são determinísticos e estáticos para inspeção visual e de acessibilidade; nenhum resultado é sorteado no navegador."
          className="mb-4"
        />
      ) : null}

      <div className="grid gap-6 md:grid-cols-2 md:items-center">
        <div className="flex min-h-52 flex-col items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--background)] p-6">
          {selected.modelId === "dice" ? (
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
          </div>

          <p role="status" aria-live="polite" className="font-mono text-xs text-[var(--muted-foreground)]">
            Estado: {phase} · Desfecho: {selected.label} · Modo visual: {reducedMotionOverride ? "instantâneo" : "animado"}
          </p>
        </div>
      </div>
    </Card>
  );
}
