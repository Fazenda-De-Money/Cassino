"use client";

import { useState } from "react";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, Button } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import type { ContentStatus } from "@/lib/cms/constants";
import { STATUS_LABELS } from "./fields";

export interface VersionRow {
  version: number;
  status: ContentStatus;
  title: string;
  author_id: string;
  updated_by: string;
  change_reason: string | null;
  based_on_version: number | null;
  reviewed_by: string | null;
  published_at: string | null;
  updated_at: string;
}

export interface HistoryRow {
  created_at: string;
  action: string;
  outcome: string;
  actor: string | null;
  actor_role: string | null;
  justification: string | null;
  before_json: string | null;
  after_json: string | null;
}

interface DiffResult {
  from: number;
  to: number;
  changes: { field: string; before: unknown; after: unknown }[];
}

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR") : "—");
const show = (v: unknown) => (v === null || v === undefined ? "—" : typeof v === "string" ? v : JSON.stringify(v));
const OUTCOME_LABEL: Record<string, string> = { SUCCESS: "Sucesso", DENIED: "Negado", ERROR: "Erro" };

export function ContentHistory({
  itemId,
  versions,
  history,
  canRollback,
  onRollback,
}: {
  itemId: string;
  versions: VersionRow[];
  history: HistoryRow[];
  canRollback: boolean;
  onRollback: (version: number) => void;
}) {
  const [diff, setDiff] = useState<DiffResult | null>(null);
  const [diffError, setDiffError] = useState<string | null>(null);

  async function compare(to: number) {
    setDiffError(null);
    try {
      setDiff(await apiFetch<DiffResult>(`/api/v1/admin/content/items/${itemId}/diff?from=${to - 1}&to=${to}`));
    } catch (err) {
      setDiffError(err instanceof ApiClientError ? err.message : "Falha ao comparar versões.");
    }
  }

  return (
    <div className="space-y-4">
      <DataTable
        caption="Versões"
        rows={versions}
        rowKey={(v) => String(v.version)}
        columns={[
          { key: "v", header: "Versão", render: (v) => <span className="font-mono">v{v.version}{v.based_on_version ? ` ← v${v.based_on_version}` : ""}</span> },
          { key: "s", header: "Status", render: (v) => <Badge tone={STATUS_LABELS[v.status].tone}>{STATUS_LABELS[v.status].label}</Badge> },
          { key: "t", header: "Título", render: (v) => v.title },
          { key: "r", header: "Motivo", render: (v) => <span className="text-xs">{v.change_reason ?? "—"}</span> },
          { key: "p", header: "Publicada em", render: (v) => <span className="text-xs">{fmt(v.published_at)}</span> },
          {
            key: "a",
            header: "Ações",
            render: (v) => (
              <div className="flex flex-wrap gap-1">
                {v.version > 1 ? <Button variant="secondary" onClick={() => void compare(v.version)}>Comparar com v{v.version - 1}</Button> : null}
                {canRollback && v.status === "ARCHIVED" ? <Button variant="secondary" onClick={() => onRollback(v.version)}>Restaurar v{v.version}</Button> : null}
              </div>
            ),
          },
        ]}
      />

      {diffError ? <p role="alert" className="text-sm text-[var(--destructive-text,var(--destructive))]">{diffError}</p> : null}
      {diff ? (
        <section aria-label={`Diferenças entre v${diff.from} e v${diff.to}`} className="rounded-md border p-3">
          <h3 className="mb-2 text-sm font-semibold">Diferenças v{diff.from} → v{diff.to}</h3>
          {diff.changes.length ? (
            <ul className="space-y-1 text-sm">
              {diff.changes.map((c) => (
                <li key={c.field}><span className="font-mono">{c.field}</span>: <del className="opacity-70">{show(c.before)}</del> → <ins className="no-underline font-medium">{show(c.after)}</ins></li>
              ))}
            </ul>
          ) : <p className="text-sm text-[var(--muted-foreground)]">Sem diferenças de conteúdo.</p>}
        </section>
      ) : null}

      <DataTable
        caption="Histórico auditado (cadeia audit_logs)"
        rows={history}
        rowKey={(h) => `${h.created_at}-${h.action}`}
        emptyText="Sem eventos."
        columns={[
          { key: "d", header: "Data", render: (h) => <span className="text-xs">{fmt(h.created_at)}</span> },
          { key: "a", header: "Ação", render: (h) => <span className="font-mono text-xs">{h.action}</span> },
          { key: "o", header: "Resultado", render: (h) => <Badge tone={h.outcome === "SUCCESS" ? "success" : "danger"}>{OUTCOME_LABEL[h.outcome] ?? h.outcome}</Badge> },
          { key: "u", header: "Identidade", render: (h) => <span className="text-xs">{h.actor ?? "—"} ({h.actor_role ?? "—"})</span> },
          { key: "j", header: "Justificativa", render: (h) => <span className="text-xs">{h.justification ?? "—"}</span> },
          { key: "c", header: "Antes → depois", render: (h) => <span className="font-mono text-[11px]">{h.before_json ?? "—"} → {h.after_json ?? "—"}</span> },
        ]}
      />
    </div>
  );
}
