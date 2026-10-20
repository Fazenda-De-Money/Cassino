"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useToast } from "@/components/providers/ToastProvider";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, Button, SectionPanel } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import type { AuthenticatedActor } from "@/lib/types";

interface AdminSessionRow {
  id: string;
  email: string;
  role: string;
  user_agent_label: string;
  generation: number;
  last_active_at: string;
  revoked_at: string | null;
  revoked_reason: string | null;
}

function SessionsAdminContent({ actor }: { actor: AuthenticatedActor }) {
  const { pushToast } = useToast();
  const [rows, setRows] = useState<AdminSessionRow[]>([]);
  const [onlyActive, setOnlyActive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revokeId, setRevokeId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ items: AdminSessionRow[] }>(
        `/api/v1/admin/sessions?onlyActive=${onlyActive ? "true" : "false"}`,
      );
      setRows(res.items);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Erro ao carregar sessões.");
    } finally {
      setLoading(false);
    }
  }, [onlyActive]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function handleRevoke(reason: string) {
    if (!revokeId) return;
    try {
      await apiFetch(`/api/v1/admin/sessions/${revokeId}`, {
        method: "DELETE",
        body: JSON.stringify({ reason }),
      });
      pushToast({ kind: "success", title: "Sessão revogada administrativamente" });
      setRevokeId(null);
      load();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Erro ao revogar" });
    }
  }

  const canRevoke = actor.permissions.includes("admin:sessions:revoke");

  return (
    <SectionPanel
      title="Monitoramento & Revogação de Sessões"
      action={
        <Button variant="secondary" onClick={() => setOnlyActive((v) => !v)}>
          {onlyActive ? "Mostrar Todas" : "Somente Ativas"}
        </Button>
      }
    >
      <DataTable
        loading={loading}
        error={error}
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          {
            key: "usr",
            header: "Usuário",
            render: (r) => (
              <div>
                <p className="font-mono text-xs">{r.email}</p>
                <Badge>{r.role}</Badge>
              </div>
            ),
          },
          { key: "gen", header: "RTR Gen", render: (r) => <span className="font-mono">v{r.generation}</span> },
          { key: "act", header: "Última Atividade", render: (r) => <span className="font-mono text-xs">{r.last_active_at}</span> },
          {
            key: "st",
            header: "Estado",
            render: (r) =>
              r.revoked_at ? <Badge tone="danger">Revogada ({r.revoked_reason})</Badge> : <Badge tone="success">Ativa</Badge>,
          },
          {
            key: "op",
            header: "Ação",
            render: (r) =>
              canRevoke && !r.revoked_at ? (
                <Button variant="danger" onClick={() => setRevokeId(r.id)}>Revogar</Button>
              ) : (
                <span className="text-xs text-[var(--muted-foreground)]">—</span>
              ),
          },
        ]}
      />

      <ConfirmActionModal
        open={revokeId !== null}
        danger
        title="Revogar Sessão Administrativamente"
        description="Esta ação encerrará imediatamente a sessão selecionada e invalidará seus refresh tokens."
        onCancel={() => setRevokeId(null)}
        onConfirm={handleRevoke}
      />
    </SectionPanel>
  );
}

export default function BackofficeSessionsPage() {
  return <AppShell mode="backoffice" title="F. Monitoramento de Sessões">{(actor) => <SessionsAdminContent actor={actor} />}</AppShell>;
}
