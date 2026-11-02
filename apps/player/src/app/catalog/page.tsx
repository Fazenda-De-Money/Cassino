"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";
import { Select } from "@/components/ui/FormFields";
import { Skeleton } from "@/components/ui/Skeleton";
import { playerFetch } from "@/lib/client/api";
import type { CatalogResponsePayload } from "@/lib/server/game-engine-contracts";

export default function CatalogPage() {
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const { data, isLoading, error } = useQuery({
    queryKey: ["catalog"],
    queryFn: () => playerFetch<CatalogResponsePayload>("/api/catalog"),
  });

  const filtered = (data?.models ?? []).filter((item) => categoryFilter === "all" || item.category === categoryFilter);

  return (
    <PlayerShell
      title="Catálogo Experimental"
      subtitle="Modelos matemáticos oficiais do CORE_ZERO sem execução ou sorteio no cliente."
    >
      <div className="space-y-6">
        {data ? (
          <AlertBanner
            kind={data.engineStatus === "LIVE_GAME_ENGINE" ? "success" : "warning"}
            title={`Origem do catálogo: ${data.engineStatus}`}
            detail={`${data.detail} Endpoint: ${data.engineEndpoint}.`}
          />
        ) : null}

        {error ? (
          <AlertBanner kind="error" title="Erro ao consultar catálogo" detail="Não foi possível carregar /api/catalog." />
        ) : null}

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="w-full max-w-xs">
            <Select
              label="Filtrar por família"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">Todos os modelos (4)</option>
              <option value="dice">Dados (dice)</option>
              <option value="coinflip">Cara ou Coroa (coinflip)</option>
              <option value="roulette">Roleta Experimental (roulette_eu)</option>
              <option value="slots">Máquina de Símbolos (slots_3x1)</option>
            </Select>
          </div>
          {data ? <ConnectivityBadge status={data.engineStatus} /> : null}
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-64" />
            <Skeleton className="h-64" />
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {filtered.map((entry) => {
              const primaryMode = entry.model.modes[0];
              return (
                <Card key={entry.model.id} className="flex flex-col justify-between">
                  <div>
                    <CardHeader
                      title={entry.model.name}
                      subtitle={`${entry.model.id} · ${entry.model.version}`}
                      action={<ConnectivityBadge status={entry.dataOrigin} />}
                    />
                    <p className="max-w-[65ch] text-sm text-[var(--muted-foreground)]">{entry.model.description}</p>

                    <dl className="mt-4 grid grid-cols-2 gap-3 rounded-md border border-[var(--border)] bg-[var(--muted)]/40 p-3 text-xs">
                      <div>
                        <dt className="text-[var(--muted-foreground)]">RTP Teórico</dt>
                        <dd className="font-mono font-semibold tabular-nums text-[var(--foreground)]">
                          {(primaryMode.theoretical_rtp * 100).toFixed(4)}%
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--muted-foreground)]">Espaço amostral</dt>
                        <dd className="font-mono font-semibold tabular-nums text-[var(--foreground)]">
                          {entry.model.outcome_space_size.toLocaleString("pt-BR")}
                        </dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-[var(--muted-foreground)]">Distribuição</dt>
                        <dd className="mt-0.5 text-[var(--foreground)]">{entry.model.distribution_summary}</dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-[var(--muted-foreground)]">SpecDigest (SHA-256)</dt>
                        <dd className="mt-0.5 truncate font-mono text-[var(--muted-foreground)]">
                          {entry.model.spec_digest}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-4 space-y-2 text-xs">
                      <p className="font-semibold text-[var(--foreground)]">Documentação & Verificações</p>
                      <p className="text-[var(--muted-foreground)]">{entry.documentationSummary}</p>
                      <div className="flex flex-wrap gap-2">
                        <Badge tone={entry.authoritative ? "success" : "warning"}>
                          Disponibilidade: {entry.availability}
                        </Badge>
                        {entry.verificationHistory.map((run) => (
                          <Badge key={run.runId} tone="neutral">
                            {run.suite}: p={run.chiSquarePValue.toFixed(4)} ({run.withinCi95 ? "IC95 OK" : "Fora IC95"})
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap gap-3">
                    <Link
                      href={`/simulation/${entry.model.id}`}
                      className="inline-flex min-h-11 items-center rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)] hover:opacity-90"
                    >
                      Inspecionar no Simulation Studio
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </PlayerShell>
  );
}
