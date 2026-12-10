"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useToast } from "@/components/providers/ToastProvider";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, Button, SectionPanel } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import type { AuthenticatedActor, Permission, Role } from "@/lib/types";

interface ApprovalRow {
  id: string;
  action_type: string;
  target_resource_type: string;
  target_resource_id: string;
  payload_json: string;
  justification: string;
  maker_id: string;
  maker_handle: string;
  maker_role: string;
  status: string;
  checker_handle: string | null;
  created_at: string;
}

function PermissionsAndApprovalsContent({ actor }: { actor: AuthenticatedActor }) {
  const { pushToast } = useToast();
  const [approvals, setApprovals] = useState<ApprovalRow[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [allPermissions, setAllPermissions] = useState<Permission[]>([]);
  const [assignments, setAssignments] = useState<Array<{ role: Role; permission: Permission }>>([]);
  const [loading, setLoading] = useState(true);
  const [decisionModal, setDecisionModal] = useState<null | { id: string; mode: "approve" | "reject"; summary: string }>(null);

  const canReadPerms = actor.permissions.includes("admin:permissions:read");
  const canDecide = actor.permissions.includes("admin:approvals:decide");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const apr = await apiFetch<{ items: ApprovalRow[] }>("/api/v1/admin/approvals");
      setApprovals(apr.items);
      if (canReadPerms) {
        const perms = await apiFetch<{
          roles: Role[];
          allPermissions: Permission[];
          assignments: Array<{ role: Role; permission: Permission }>;
        }>("/api/v1/admin/permissions");
        setRoles(perms.roles);
        setAllPermissions(perms.allPermissions);
        setAssignments(perms.assignments);
      }
    } finally {
      setLoading(false);
    }
  }, [canReadPerms]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function handleDecision(note: string) {
    if (!decisionModal) return;
    try {
      await apiFetch(`/api/v1/admin/approvals/${decisionModal.id}/${decisionModal.mode}`, {
        method: "POST",
        body: JSON.stringify({ note }),
      });
      pushToast({
        kind: "success",
        title: decisionModal.mode === "approve" ? "Solicitação aprovada e executada" : "Solicitação rejeitada",
      });
      setDecisionModal(null);
      load();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Erro na decisão" });
    }
  }

  const assignedSet = new Set(assignments.map((a) => `${a.role}:${a.permission}`));

  return (
    <div className="space-y-6">
      <SectionPanel
        title="Fila de Aprovações Maker-Checker (Segregação de Funções)"
        subtitle="O solicitante (Maker) é impedido de aprovar a própria solicitação."
      >
        <DataTable
          loading={loading}
          rows={approvals}
          rowKey={(r) => r.id}
          columns={[
            {
              key: "tp",
              header: "Operação",
              render: (r) => (
                <div>
                  <p className="font-mono text-xs font-semibold">{r.action_type}</p>
                  <p className="text-xs text-[var(--muted-foreground)]">{r.target_resource_id}</p>
                </div>
              ),
            },
            { key: "mk", header: "Maker", render: (r) => <span className="font-mono text-xs">{r.maker_handle} ({r.maker_role})</span> },
            { key: "jst", header: "Justificativa", render: (r) => <span className="text-xs">{r.justification}</span> },
            {
              key: "st",
              header: "Status",
              render: (r) => (
                <Badge tone={r.status === "APPROVED" ? "success" : r.status === "REJECTED" ? "danger" : "warning"}>
                  {r.status}
                </Badge>
              ),
            },
            {
              key: "act",
              header: "Decisão Checker",
              render: (r) => {
                if (r.status !== "PENDING") {
                  return <span className="text-xs text-[var(--muted-foreground)]">{r.checker_handle || "—"}</span>;
                }
                const isSelf = r.maker_id === actor.id;
                if (!canDecide) return <span className="text-xs text-[var(--muted-foreground)]">Somente leitura</span>;
                return (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="primary"
                      disabled={isSelf}
                      title={isSelf ? "Bloqueado por SoD: Maker não pode aprovar própria solicitação" : "Aprovar"}
                      onClick={() => setDecisionModal({ id: r.id, mode: "approve", summary: r.action_type })}
                    >
                      {isSelf ? "Autoaprovação Bloqueada" : "Aprovar"}
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => setDecisionModal({ id: r.id, mode: "reject", summary: r.action_type })}
                    >
                      Rejeitar
                    </Button>
                  </div>
                );
              },
            },
          ]}
        />
      </SectionPanel>

      {canReadPerms ? (
        <SectionPanel title="Matriz RBAC (Papéis × Permissões)" subtitle="Princípio de menor privilégio persistido no banco">
          <div tabIndex={0} role="region" aria-label="Matriz RBAC de papéis e permissões" className="overflow-x-auto rounded-lg border">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b bg-[var(--muted)]">
                <tr>
                  <th className="px-3 py-2 font-semibold">Permissão</th>
                  {roles.map((r) => (
                    <th key={r} className="px-2 py-2 text-center font-semibold">{r}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {allPermissions.map((perm) => (
                  <tr key={perm}>
                    <td className="px-3 py-2 font-mono">{perm}</td>
                    {roles.map((r) => (
                      <td key={r} className="px-2 py-2 text-center">
                        {assignedSet.has(`${r}:${perm}`) ? "S" : "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionPanel>
      ) : null}

      <ConfirmActionModal
        open={decisionModal !== null}
        danger={decisionModal?.mode === "reject"}
        title={decisionModal?.mode === "approve" ? "Confirmar Aprovação (Checker)" : "Rejeitar Solicitação"}
        description={`Decisão para ${decisionModal?.summary}.`}
        onCancel={() => setDecisionModal(null)}
        onConfirm={handleDecision}
      />
    </div>
  );
}

export default function BackofficePermissionsPage() {
  return (
    <AppShell mode="backoffice" title="J. Gerenciamento de Permissões & Aprovações">
      {(actor) => <PermissionsAndApprovalsContent actor={actor} />}
    </AppShell>
  );
}
