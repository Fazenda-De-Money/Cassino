"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConnectivityBadge, type ConnectivityKind } from "@/components/ui/ConnectivityBadge";
import { Skeleton } from "@/components/ui/Skeleton";
import { playerFetch } from "@/lib/client/api";

interface ServiceItem {
  id: string;
  label: string;
  endpoint: string;
  status: ConnectivityKind;
  latencyMs: number | null;
  detail: string;
  checkedAt: string;
}

export function ServicesHealthPanel() {
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["services", "health"],
    queryFn: () => playerFetch<{ checkedAt: string; services: ServiceItem[] }>("/api/services/health"),
  });

  return (
    <Card>
      <CardHeader
        title="Conectividade dos 5 Serviços Locais (Loopback)"
        subtitle="Verificação real em 127.0.0.1 sem métricas fabricadas."
        action={
          <Button variant="secondary" loading={isFetching} onClick={() => void refetch()}>
            Atualizar sondagem
          </Button>
        }
      />

      {isLoading ? (
        <Skeleton className="h-32" />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          {(data?.services ?? []).map((svc) => (
            <div key={svc.id} className="rounded-md border border-[var(--border)] bg-[var(--muted)]/40 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[var(--foreground)]">{svc.label}</span>
                <ConnectivityBadge status={svc.status} />
              </div>
              <p className="mt-1.5 font-mono text-[var(--muted-foreground)]">
                {svc.endpoint} {svc.latencyMs !== null ? `· ${svc.latencyMs}ms` : ""}
              </p>
              <p className="mt-1 text-[var(--muted-foreground)]">{svc.detail}</p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
