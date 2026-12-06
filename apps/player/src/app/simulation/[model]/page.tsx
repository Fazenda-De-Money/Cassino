"use client";

import { ChevronDown } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { EmeraldStageWorkspace } from "@/components/presentation-05d/EmeraldStageWorkspace";
import { CATALOG_V1_MODELS } from "@/lib/presentation/catalog-v1";
import type { PresentationModelId } from "@/lib/presentation/event-book-types";

const LazySimulationModelAnalytics = dynamic(
  () =>
    import("@/components/simulation/SimulationModelAnalytics").then(
      (m) => m.SimulationModelAnalytics,
    ),
  {
    ssr: false,
    loading: () => <div className="h-32 animate-pulse rounded-xl bg-[var(--surface)]" />,
  },
);

const CANONICAL_STAGE_MODELS = new Set<PresentationModelId>([
  "roulette_eu",
  "slots_3x1",
  "dice",
  "coinflip",
  "plinko",
  "limbo",
]);

export default function SimulationModelDetailPage() {
  const router = useRouter();
  const params = useParams<{ model: string }>();
  const modelId = params?.model ?? "dice";
  const isCanonical = CANONICAL_STAGE_MODELS.has(modelId as PresentationModelId);
  const canonicalModelId: PresentationModelId = isCanonical
    ? (modelId as PresentationModelId)
    : "dice";
  const spec = CATALOG_V1_MODELS[canonicalModelId];
  const [analyticsOpen, setAnalyticsOpen] = useState(false);

  return (
    <PlayerShell title={spec.title} hidePageHeader compactMainPadding>
      <div className="space-y-4">
        {isCanonical ? (
          <EmeraldStageWorkspace
            initialModelId={canonicalModelId}
            embedded
            playerMode
            onNavigateModel={(nextModel) => router.push(`/simulation/${nextModel}`)}
          />
        ) : null}

        <section
          aria-label="Análise estatística e estúdio técnico"
          className="mx-auto w-full max-w-[1120px] space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3 sm:px-4">
            <button
              type="button"
              data-testid="toggle-secondary-analytics-btn"
              aria-expanded={analyticsOpen || !isCanonical}
              onClick={() => setAnalyticsOpen((prev) => !prev)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-3.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)] sm:text-sm"
            >
              <span>Análise estatística e histórico técnico</span>
              <ChevronDown
                aria-hidden="true"
                className={`h-4 w-4 transition-transform ${analyticsOpen ? "rotate-180" : ""}`}
              />
            </button>

            <Link
              href="/simulation"
              className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--foreground)] hover:border-[var(--primary)] sm:text-sm"
            >
              Estúdio completo
            </Link>
          </div>

          {analyticsOpen || !isCanonical ? (
            <LazySimulationModelAnalytics modelId={modelId} />
          ) : null}
        </section>
      </div>
    </PlayerShell>
  );
}
