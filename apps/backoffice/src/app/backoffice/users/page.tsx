"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useToast } from "@/components/providers/ToastProvider";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, Button, Input, SectionPanel, Select } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import { ROLES, USER_STATUSES, type AuthenticatedActor, type Role, type UserStatus } from "@/lib/types";

interface AdminUserRow {
  id: string;
  email: string;
  synthetic_handle: string;
  display_name: string;
  role: Role;
  status: UserStatus;
  kyc_status: string;
  eligibility_status: string;
  risk_score: number;
  risk_tier: string;
  available_credits: number;
  points_balance: number;
}

function maskEmail(email: string): string {
  const atIdx = email.indexOf("@");
  if (atIdx <= 0) return "***";
  const local = email.slice(0, atIdx);
  const domain = email.slice(atIdx + 1);
  if (!domain) return "***";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

function UsersContent({ actor }: { actor: AuthenticatedActor }) {
  const { pushToast } = useToast();
  const [rows, setRows] = useState<AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [pendingAction, setPendingAction] = useState<null | {
    userId: string;
    email: string;
    actionType: "USER_STATUS_CHANGE" | "USER_ROLE_CHANGE";
    status?: UserStatus;
    role?: Role;
  }>(null);

  const [selectedVerifUser, setSelectedVerifUser] = useState<AdminUserRow | null>(null);
  const [kycStatus, setKycStatus] = useState("VERIFIED_SIMULATED");
  const [eligibilityStatus, setEligibilityStatus] = useState("ELIGIBLE");
  const [riskScore, setRiskScore] = useState("15");
  const [verifJustification, setVerifJustification] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "15" });
      if (search.trim()) qs.set("search", search.trim());
      if (roleFilter) qs.set("role", roleFilter);
      if (statusFilter) qs.set("status", statusFilter);
      const res = await apiFetch<{ items: AdminUserRow[]; total: number }>(`/api/v1/admin/users?${qs.toString()}`);
      setRows(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Erro ao listar usuários.");
    } finally {
      setLoading(false);
    }
  }, [page, search, roleFilter, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function submitMakerRequest(justification: string) {
    if (!pendingAction) return;
    try {
      await apiFetch(`/api/v1/admin/users/${pendingAction.userId}`, {
        method: "PATCH",
        body: JSON.stringify({
          actionType: pendingAction.actionType,
          status: pendingAction.status,
          role: pendingAction.role,
          justification,
        }),
      });
      pushToast({
        kind: "success",
        title: "Solicitação Maker-Checker registrada",
        detail: "Aguarda aprovação de um segundo operador em Permissões & Aprovações.",
      });
      setPendingAction(null);
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Erro" });
    }
  }

  async function submitVerificationReview(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedVerifUser) return;
    try {
      await apiFetch(`/api/v1/admin/users/${selectedVerifUser.id}/verifications`, {
        method: "PATCH",
        body: JSON.stringify({
          kycStatus,
          eligibilityStatus,
          riskScore: Number(riskScore),
          justification: verifJustification,
        }),
      });
      pushToast({ kind: "success", title: "Verificações simuladas atualizadas" });
      setSelectedVerifUser(null);
      setVerifJustification("");
      load();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Erro ao revisar" });
    }
  }

  const canWriteUsers = actor.permissions.includes("admin:users:write");
  const canChangeRole = actor.permissions.includes("admin:users:role");
  const canReviewVerif = actor.permissions.includes("admin:verifications:review");

  return (
    <div className="space-y-6">
      <SectionPanel title="Gerenciamento de Usuários Sintéticos" subtitle="Alterações de estado e papel exigem fluxo Maker-Checker">
        <div className="mb-4 grid gap-3 sm:grid-cols-4">
          <Input
            placeholder="Buscar e-mail, handle ou nome"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
          <Select
            aria-label="Filtrar por papel"
            value={roleFilter}
            onChange={(e) => {
              setPage(1);
              setRoleFilter(e.target.value);
            }}
          >
            <option value="">Todos os papéis</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </Select>
          <Select
            aria-label="Filtrar por estado"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
          >
            <option value="">Todos os estados</option>
            {USER_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
          <Button variant="secondary" onClick={load}>Atualizar Lista</Button>
        </div>

        <DataTable
          loading={loading}
          error={error}
          rows={rows}
          total={total}
          page={page}
          pageSize={15}
          onPageChange={setPage}
          rowKey={(r) => r.id}
          columns={[
            {
              key: "usr",
              header: "Usuário",
              render: (r) => (
                <div>
                  <p className="font-medium">{r.display_name}</p>
                  <p className="font-mono text-xs text-[var(--muted-foreground)]">{maskEmail(r.email)}</p>
                </div>
              ),
            },
            { key: "role", header: "Papel", render: (r) => <Badge tone="info">{r.role}</Badge> },
            {
              key: "st",
              header: "Estado",
              render: (r) => <Badge tone={r.status === "ACTIVE" ? "success" : "danger"}>{r.status}</Badge>,
            },
            {
              key: "verif",
              header: "KYC / Risco",
              render: (r) => (
                <div className="space-y-1 text-xs">
                  <p>{r.kyc_status}</p>
                  <p className="text-[var(--muted-foreground)]">
                    {r.eligibility_status} · {r.risk_tier} ({r.risk_score})
                  </p>
                </div>
              ),
            },
            {
              key: "acts",
              header: "Ações",
              render: (r) => (
                <div className="flex flex-wrap gap-2">
                  {canWriteUsers ? (
                    <Button
                      variant={r.status === "ACTIVE" ? "danger" : "secondary"}
                      onClick={() =>
                        setPendingAction({
                          userId: r.id,
                          email: r.email,
                          actionType: "USER_STATUS_CHANGE",
                          status: r.status === "ACTIVE" ? "SUSPENDED_ADMIN" : "ACTIVE",
                        })
                      }
                    >
                      {r.status === "ACTIVE" ? "Suspender (MC)" : "Reativar (MC)"}
                    </Button>
                  ) : null}
                  {canChangeRole && r.role === "PLAYER" ? (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setPendingAction({
                          userId: r.id,
                          email: r.email,
                          actionType: "USER_ROLE_CHANGE",
                          role: "SUPPORT",
                        })
                      }
                    >
                      Promover Support (MC)
                    </Button>
                  ) : null}
                  {canReviewVerif ? (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setSelectedVerifUser(r);
                        setKycStatus(r.kyc_status);
                        setEligibilityStatus(r.eligibility_status);
                        setRiskScore(String(r.risk_score));
                      }}
                    >
                      Revisar KYC/Risco
                    </Button>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      </SectionPanel>

      {selectedVerifUser ? (
        <SectionPanel
          title={`Revisão Simulada — ${maskEmail(selectedVerifUser.email)}`}
          action={<Button variant="ghost" onClick={() => setSelectedVerifUser(null)}>Fechar</Button>}
        >
          <form onSubmit={submitVerificationReview} className="grid gap-3 sm:grid-cols-4">
            <Select value={kycStatus} onChange={(e) => setKycStatus(e.target.value)}>
              <option value="PENDING_SIMULATED">PENDING_SIMULATED</option>
              <option value="VERIFIED_SIMULATED">VERIFIED_SIMULATED</option>
              <option value="MANUAL_REVIEW">MANUAL_REVIEW</option>
              <option value="REJECTED_SIMULATED">REJECTED_SIMULATED</option>
            </Select>
            <Select value={eligibilityStatus} onChange={(e) => setEligibilityStatus(e.target.value)}>
              <option value="ELIGIBLE">ELIGIBLE</option>
              <option value="RESTRICTED_REGION">RESTRICTED_REGION</option>
              <option value="SELF_EXCLUDED">SELF_EXCLUDED</option>
              <option value="SUSPENDED">SUSPENDED</option>
            </Select>
            <Input type="number" min={0} max={100} value={riskScore} onChange={(e) => setRiskScore(e.target.value)} />
            <Input
              required
              minLength={5}
              placeholder="Justificativa compliance"
              value={verifJustification}
              onChange={(e) => setVerifJustification(e.target.value)}
            />
            <div className="sm:col-span-4">
              <Button type="submit">Registrar Revisão Auditada</Button>
            </div>
          </form>
        </SectionPanel>
      ) : null}

      <ConfirmActionModal
        open={pendingAction !== null}
        danger={pendingAction?.status === "SUSPENDED_ADMIN"}
        title="Solicitar Operação via Maker-Checker"
        description={`Ação ${pendingAction?.actionType} para ${pendingAction?.email ? maskEmail(pendingAction.email) : "***"}. Um segundo operador distinto deverá aprovar antes da efetivação.`}
        onCancel={() => setPendingAction(null)}
        onConfirm={submitMakerRequest}
      />
    </div>
  );
}

export default function BackofficeUsersPage() {
  return <AppShell mode="backoffice" title="B. Gerenciamento de Usuários">{(actor) => <UsersContent actor={actor} />}</AppShell>;
}
