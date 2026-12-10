"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useToast } from "@/components/providers/ToastProvider";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, Button, Input, SectionPanel, Select } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import type { AuthenticatedActor } from "@/lib/types";

interface RewardsPayload {
  catalog: Array<{ id: string; code: string; title: string; category: string; points_cost: number; monetary_value: number }>;
  rules: Array<{ id: string; rule_code: string; version: number; title: string; points_amount: number; max_grants_per_user: number; expiration_days: number }>;
  campaigns: Array<{ id: string; code: string; title: string; status: string; rule_code: string; rule_version: number; points_amount: number }>;
  grants: Array<{ id: string; email: string; campaign_code: string; points_amount: number; status: string; idempotency_key: string; expires_at: string }>;
}

function RewardsAdminContent({ actor }: { actor: AuthenticatedActor }) {
  const { pushToast } = useToast();
  const [data, setData] = useState<RewardsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const [campCode, setCampCode] = useState("");
  const [campTitle, setCampTitle] = useState("");
  const [campDesc, setCampDesc] = useState("");
  const [ruleId, setRuleId] = useState("");
  const [catalogId, setCatalogId] = useState("");

  const [grantUserId, setGrantUserId] = useState("usr_player_alpha");
  const [grantCampaignId, setGrantCampaignId] = useState("");
  const [grantPeriod, setGrantPeriod] = useState("2026-12");

  const [modalAction, setModalAction] = useState<null | { type: "activate" | "revoke"; id: string }>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<RewardsPayload>("/api/v1/admin/rewards");
      setData(res);
      if (!ruleId && res.rules[0]) setRuleId(res.rules[0].id);
      if (!catalogId && res.catalog[0]) setCatalogId(res.catalog[0].id);
      if (!grantCampaignId && res.campaigns[0]) setGrantCampaignId(res.campaigns[0].id);
    } finally {
      setLoading(false);
    }
  }, [ruleId, catalogId, grantCampaignId]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function createCampaignHandler(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/admin/rewards/campaigns", {
        method: "POST",
        body: JSON.stringify({ code: campCode, title: campTitle, description: campDesc, ruleId, catalogId }),
      });
      setCampCode("");
      setCampTitle("");
      setCampDesc("");
      pushToast({ kind: "success", title: "Campanha criada (INACTIVE por padrão)" });
      load();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Erro ao criar campanha" });
    }
  }

  async function submitGrantRequest(e: React.FormEvent) {
    e.preventDefault();
    try {
      const idempotencyKey = `grant-${grantUserId}-${grantCampaignId}-${grantPeriod}-${Date.now()}`;
      await apiFetch("/api/v1/admin/rewards/grants", {
        method: "POST",
        body: JSON.stringify({
          userId: grantUserId,
          campaignId: grantCampaignId,
          grantPeriodKey: grantPeriod,
          idempotencyKey,
          justification: "Concessão experimental via back-office sujeita a aprovação.",
        }),
      });
      pushToast({ kind: "success", title: "Concessão enviada para aprovação Maker-Checker" });
      load();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Concessão bloqueada" });
    }
  }

  async function runExpireSweep() {
    const res = await apiFetch<{ expiredCount: number }>("/api/v1/admin/rewards/expire", { method: "POST" });
    pushToast({ kind: "info", title: `Expiração executada (${res.expiredCount} encerradas)` });
    load();
  }

  async function confirmModal(justification: string) {
    if (!modalAction) return;
    try {
      if (modalAction.type === "activate") {
        await apiFetch(`/api/v1/admin/rewards/campaigns/${modalAction.id}/activate`, {
          method: "POST",
          body: JSON.stringify({ justification }),
        });
        pushToast({ kind: "success", title: "Ativação solicitada via Maker-Checker" });
      } else {
        await apiFetch(`/api/v1/admin/rewards/grants/${modalAction.id}/revoke`, {
          method: "POST",
          body: JSON.stringify({ reason: justification }),
        });
        pushToast({ kind: "success", title: "Revogação solicitada via Maker-Checker" });
      }
      setModalAction(null);
      load();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Erro" });
    }
  }

  const canWrite = actor.permissions.includes("admin:rewards:write");
  const canGrant = actor.permissions.includes("admin:rewards:grant");
  const canRevoke = actor.permissions.includes("admin:rewards:revoke");

  return (
    <div className="space-y-6">
      <SectionPanel
        title="Campanhas Experimentais (Desativadas por Padrão)"
        subtitle="Pontos não conversíveis em dinheiro, separados do ledger. Regras proíbem recuperação de perdas."
        action={canWrite ? <Button variant="secondary" onClick={runExpireSweep}>Processar Expiração</Button> : undefined}
      >
        <DataTable
          loading={loading}
          rows={data?.campaigns ?? []}
          rowKey={(r) => r.id}
          columns={[
            { key: "cd", header: "Código", render: (r) => <span className="font-mono text-xs">{r.code}</span> },
            { key: "tl", header: "Campanha", render: (r) => r.title },
            { key: "rl", header: "Regra", render: (r) => <span className="font-mono text-xs">{r.rule_code} v{r.rule_version} ({r.points_amount} PTS)</span> },
            {
              key: "st",
              header: "Status",
              render: (r) => <Badge tone={r.status === "ACTIVE" ? "success" : "warning"}>{r.status}</Badge>,
            },
            {
              key: "act",
              header: "Ação",
              render: (r) =>
                canWrite && r.status === "INACTIVE" ? (
                  <Button variant="secondary" onClick={() => setModalAction({ type: "activate", id: r.id })}>
                    Solicitar Ativação (MC)
                  </Button>
                ) : (
                  <span className="text-xs text-[var(--muted-foreground)]">—</span>
                ),
            },
          ]}
        />
      </SectionPanel>

      <div className="grid gap-6 lg:grid-cols-2">
        {canWrite ? (
          <SectionPanel title="Nova Campanha (Inicia INACTIVE)">
            <form onSubmit={createCampaignHandler} className="space-y-3">
              <Input placeholder="Código (ex.: CAMP_LAB_03)" required value={campCode} onChange={(e) => setCampCode(e.target.value)} />
              <Input placeholder="Título" required value={campTitle} onChange={(e) => setCampTitle(e.target.value)} />
              <Input placeholder="Descrição ética sem incentivo a perdas" required value={campDesc} onChange={(e) => setCampDesc(e.target.value)} />
              <Select aria-label="Regra da campanha" value={ruleId} onChange={(e) => setRuleId(e.target.value)}>
                {(data?.rules ?? []).map((r) => (
                  <option key={r.id} value={r.id}>{r.rule_code} v{r.version} — {r.points_amount} PTS</option>
                ))}
              </Select>
              <Select aria-label="Item do catálogo" value={catalogId} onChange={(e) => setCatalogId(e.target.value)}>
                {(data?.catalog ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.title} (valor monetário: {c.monetary_value})</option>
                ))}
              </Select>
              <Button type="submit">Criar Campanha Desativada</Button>
            </form>
          </SectionPanel>
        ) : null}

        {canGrant ? (
          <SectionPanel title="Solicitar Concessão de Pontos (Maker-Checker)">
            <form onSubmit={submitGrantRequest} className="space-y-3">
              <Input placeholder="ID do usuário (ex.: usr_player_alpha)" required value={grantUserId} onChange={(e) => setGrantUserId(e.target.value)} />
              <Select aria-label="Campanha para concessão" value={grantCampaignId} onChange={(e) => setGrantCampaignId(e.target.value)}>
                {(data?.campaigns ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.code} ({c.status})</option>
                ))}
              </Select>
              <Input placeholder="Período (ex.: 2026-12)" required value={grantPeriod} onChange={(e) => setGrantPeriod(e.target.value)} />
              <Button type="submit">Enviar Concessão para Aprovação</Button>
            </form>
          </SectionPanel>
        ) : null}
      </div>

      <SectionPanel title="Histórico de Concessões & Revogação Auditável">
        <DataTable
          loading={loading}
          rows={data?.grants ?? []}
          rowKey={(r) => r.id}
          columns={[
            { key: "em", header: "Usuário", render: (r) => <span className="font-mono text-xs">{r.email}</span> },
            { key: "cp", header: "Campanha", render: (r) => <span className="font-mono text-xs">{r.campaign_code}</span> },
            { key: "pt", header: "Pontos", render: (r) => <span className="font-mono">{r.points_amount} PTS</span> },
            {
              key: "st",
              header: "Status",
              render: (r) => <Badge tone={r.status === "GRANTED" ? "success" : r.status === "REVOKED" ? "danger" : "warning"}>{r.status}</Badge>,
            },
            {
              key: "act",
              header: "Ação",
              render: (r) =>
                canRevoke && r.status === "GRANTED" ? (
                  <Button variant="danger" onClick={() => setModalAction({ type: "revoke", id: r.id })}>
                    Revogar (MC)
                  </Button>
                ) : (
                  <span className="text-xs text-[var(--muted-foreground)]">—</span>
                ),
            },
          ]}
        />
      </SectionPanel>

      <ConfirmActionModal
        open={modalAction !== null}
        danger={modalAction?.type === "revoke"}
        title={modalAction?.type === "activate" ? "Solicitar Ativação de Campanha" : "Solicitar Revogação de Pontos"}
        description="Esta operação exige justificativa auditável e aprovação de um segundo operador."
        onCancel={() => setModalAction(null)}
        onConfirm={confirmModal}
      />
    </div>
  );
}

export default function BackofficeRewardsPage() {
  return <AppShell mode="backoffice" title="Rewards Engine Experimental">{(actor) => <RewardsAdminContent actor={actor} />}</AppShell>;
}
