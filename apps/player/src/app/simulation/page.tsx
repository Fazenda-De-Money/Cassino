"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";
import { DataTable } from "@/components/ui/DataTable";
import { playerFetch } from "@/lib/client/api";
import type { CatalogModelView, CatalogResponsePayload } from "@/lib/server/game-engine-contracts";

export default function SimulationStudioPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["catalog"],
    queryFn: () => playerFetch<CatalogResponsePayload>("/api/catalog"),
  });

  return (
    <PlayerShell
      title="Simulation Studio"
      subtitle="Análise matemática comparativa, intervalos de confiança 95% e separação explícita entre teórico e documentado."
    >
      <div className="space-y-6">
        <AlertBanner
          kind="info"
          title="Zero fabricação estatística no navegador"
          detail="As métricas observadas exibidas abaixo correspondem estritamente às execuções validadas do Terminal 2 (Python PCG64 10M e Go CSPRNG 100k) com origem marcada."
        />

        {error ? (
          <AlertBanner kind="error" title="Falha ao carregar Simulation Studio" detail="Erro ao consultar /api/catalog." />
        ) : null}

        <Card>
          <CardHeader
            title="Comparativo dos Modelos Matemáticos (v1.0.0)"
            subtitle="Selecione qualquer modelo para abrir gráficos de distribuição, paytable, IC 95% e POC visual."
            action={data ? <ConnectivityBadge status={data.engineStatus} /> : null}
          />

          <DataTable<CatalogModelView>
            caption="Resumo analítico dos 4 modelos matemáticos experimentais"
            loading={isLoading}
            rows={data?.models ?? []}
            rowKey={(item) => item.model.id}
            columns={[
              {
                key: "name",
                header: "Modelo",
                render: (item) => (
                  <div>
                    <Link
                      href={`/simulation/${item.model.id}`}
                      className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
                    >
                      {item.model.name}
                    </Link>
                    <p className="font-mono text-xs text-[var(--muted-foreground)]">
                      {item.model.id} · {item.model.version}
                    </p>
                  </div>
                ),
              },
              {
                key: "rtp",
                header: "RTP Teórico",
                align: "right",
                render: (item) => (
                  <span className="font-mono tabular-nums">
                    {(item.model.modes[0].theoretical_rtp * 100).toFixed(4)}%
                  </span>
                ),
              },
              {
                key: "edge",
                header: "House Edge",
                align: "right",
                render: (item) => (
                  <span className="font-mono tabular-nums">{(item.model.modes[0].house_edge * 100).toFixed(4)}%</span>
                ),
              },
              {
                key: "stddev",
                header: "Desvio Padrão",
                align: "right",
                render: (item) => <span className="font-mono tabular-nums">{item.model.modes[0].std_dev.toFixed(4)}</span>,
              },
              {
                key: "origin",
                header: "Origem",
                render: (item) => <ConnectivityBadge status={item.dataOrigin} />,
              },
            ]}
          />
        </Card>
      </div>
    </PlayerShell>
  );
}
