"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useToast } from "@/components/providers/ToastProvider";
import { DataTable } from "@/components/ui/DataTable";
import { AlertBanner, Badge, Button, Input, Select, SectionPanel } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

interface AuditRow {
  seq: number;
  id: string;
  created_at: string;
  actor_id: string | null;
  actor_role: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  outcome: string;
  justification: string | null;
  entry_hash: string;
}

function AuditContent() {
  const { pushToast } = useToast();
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [outcome, setOutcome] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [chainStatus, setChainStatus] = useState<{ valid: boolean; checkedCount: number; brokenAtSeq: number | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "25" });
      if (outcome) qs.set("outcome", outcome);
      if (actionFilter.trim()) qs.set("action", actionFilter.trim());
      const res = await apiFetch<{ items: AuditRow[]; total: number }>(`/api/v1/admin/audit?${qs.toString()}`);
      setRows(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Erro ao consultar auditoria.");
    } finally {
      setLoading(false);
    }
  }, [page, outcome, actionFilter]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function verifyChain() {
    try {
      const res = await apiFetch<{ valid: boolean; checkedCount: number; brokenAtSeq: number | null }>(
        "/api/v1/admin/audit/verify",
      );
      setChainStatus(res);
      pushToast({
        kind: res.valid ? "success" : "error",
        title: res.valid
          ? `Hash chain íntegra (${res.checkedCount} eventos)`
          : `Violação detectada no seq ${res.brokenAtSeq}`,
      });
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Erro" });
    }
  }

  return (
    <div className="space-y-6">
      {chainStatus ? (
        <AlertBanner
          kind={chainStatus.valid ? "info" : "error"}
          title={chainStatus.valid ? "Cadeia SHA-256 Verificada" : "Falha de Integridade"}
          detail={
            chainStatus.valid
              ? `${chainStatus.checkedCount} registros verificados sem adulteração.`
              : `Divergência detectada no registro #${chainStatus.brokenAtSeq}.`
          }
        />
      ) : null}

      <SectionPanel
        title="Trilhas de Auditoria Imutáveis (Append-Only)"
        subtitle="Protegidas por triggers SQLite e encadeamento criptográfico SHA-256"
        action={<Button onClick={verifyChain}>Verificar Integridade Hash Chain</Button>}
      >
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <Input
            placeholder="Filtrar por ação (ex.: LOGIN, APPROVAL)"
            value={actionFilter}
            onChange={(e) => {
              setPage(1);
              setActionFilter(e.target.value);
            }}
          />
          <Select
            aria-label="Filtrar por resultado"
            value={outcome}
            onChange={(e) => {
              setPage(1);
              setOutcome(e.target.value);
            }}
          >
            <option value="">Todos os desfechos</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="DENIED">DENIED</option>
            <option value="ERROR">ERROR</option>
          </Select>
          <Button variant="secondary" onClick={load}>Atualizar</Button>
        </div>

        <DataTable
          loading={loading}
          error={error}
          rows={rows}
          total={total}
          page={page}
          pageSize={25}
          onPageChange={setPage}
          rowKey={(r) => r.id}
          columns={[
            { key: "seq", header: "Seq", render: (r) => <span className="font-mono text-xs">{r.seq}</span> },
            { key: "dt", header: "Data", render: (r) => <span className="font-mono text-xs">{r.created_at}</span> },
            { key: "act", header: "Ação", render: (r) => <span className="font-mono text-xs">{r.action}</span> },
            { key: "rl", header: "Papel", render: (r) => <Badge>{r.actor_role || "ANON"}</Badge> },
            {
              key: "out",
              header: "Outcome",
              render: (r) => <Badge tone={r.outcome === "SUCCESS" ? "success" : "danger"}>{r.outcome}</Badge>,
            },
            {
              key: "hash",
              header: "Entry Hash",
              render: (r) => <span className="font-mono text-xs">{r.entry_hash.slice(0, 14)}…</span>,
            },
          ]}
        />
      </SectionPanel>
    </div>
  );
}

export default function BackofficeAuditPage() {
  return <AppShell mode="backoffice" title="I. Trilhas de Auditoria">{() => <AuditContent />}</AppShell>;
}
