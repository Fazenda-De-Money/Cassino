"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useToast } from "@/components/providers/ToastProvider";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, Button, Select, SectionPanel } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import type { AuthenticatedActor } from "@/lib/types";

interface AlertRow {
  id: string;
  created_at: string;
  severity: string;
  alert_type: string;
  summary: string;
  status: string;
  resolution_note: string | null;
}

function AlertsContent({ actor }: { actor: AuthenticatedActor }) {
  const { pushToast } = useToast();
  const [rows, setRows] = useState<AlertRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [triageTarget, setTriageTarget] = useState<null | { id: string; nextStatus: "INVESTIGATING" | "RESOLVED" | "FALSE_POSITIVE" }>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : "";
      const res = await apiFetch<{ items: AlertRow[] }>(`/api/v1/admin/security-alerts${qs}`);
      setRows(res.items);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Erro ao carregar alertas.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function submitTriage(note: string) {
    if (!triageTarget) return;
    try {
      await apiFetch(`/api/v1/admin/security-alerts/${triageTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: triageTarget.nextStatus, resolutionNote: note }),
      });
      pushToast({ kind: "success", title: "Alerta atualizado" });
      setTriageTarget(null);
      load();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Erro na triagem" });
    }
  }

  const canTriage = actor.permissions.includes("admin:alerts:triage");

  return (
    <SectionPanel title="Alertas de Segurança & Detecção de Anomalias">
      <div className="mb-4 max-w-xs">
        <Select aria-label="Filtrar por estado" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">Todos os estados</option>
          <option value="OPEN">OPEN</option>
          <option value="INVESTIGATING">INVESTIGATING</option>
          <option value="RESOLVED">RESOLVED</option>
          <option value="FALSE_POSITIVE">FALSE_POSITIVE</option>
        </Select>
      </div>

      <DataTable
        loading={loading}
        error={error}
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "dt", header: "Data", render: (r) => <span className="font-mono text-xs">{r.created_at}</span> },
          {
            key: "sev",
            header: "Severidade",
            render: (r) => <Badge tone={r.severity === "CRITICAL" || r.severity === "HIGH" ? "danger" : "warning"}>{r.severity}</Badge>,
          },
          { key: "tp", header: "Tipo", render: (r) => <span className="font-mono text-xs">{r.alert_type}</span> },
          { key: "sum", header: "Descrição", render: (r) => <span className="text-xs">{r.summary}</span> },
          { key: "st", header: "Status", render: (r) => <Badge>{r.status}</Badge> },
          {
            key: "act",
            header: "Triagem",
            render: (r) =>
              canTriage && r.status !== "RESOLVED" ? (
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => setTriageTarget({ id: r.id, nextStatus: "INVESTIGATING" })}>
                    Investigar
                  </Button>
                  <Button variant="primary" onClick={() => setTriageTarget({ id: r.id, nextStatus: "RESOLVED" })}>
                    Resolver
                  </Button>
                </div>
              ) : (
                <span className="text-xs text-[var(--muted-foreground)]">{r.resolution_note || "—"}</span>
              ),
          },
        ]}
      />

      <ConfirmActionModal
        open={triageTarget !== null}
        title="Registrar Triagem de Alerta"
        description={`Alterar estado do alerta para ${triageTarget?.nextStatus}.`}
        onCancel={() => setTriageTarget(null)}
        onConfirm={submitTriage}
      />
    </SectionPanel>
  );
}

export default function BackofficeSecurityAlertsPage() {
  return <AppShell mode="backoffice" title="G. Alertas de Segurança">{(actor) => <AlertsContent actor={actor} />}</AppShell>;
}
