"use client";

import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/providers/ToastProvider";
import { AlertBanner, Button, Select, Skeleton } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

export const REPORT_OPTIONS = [
  { key: "access", label: "Acessos agregados" },
  { key: "availability", label: "Disponibilidade" },
  { key: "errors", label: "Erros" },
  { key: "performance", label: "Performance" },
  { key: "auth-failures", label: "Falhas de autenticação (agregado)" },
  { key: "content-published", label: "Conteúdo publicado" },
  { key: "content-audit", label: "Auditoria de conteúdo" },
  { key: "admin-activity", label: "Atividade administrativa autorizada" },
] as const;

const COL_LABELS: Record<string, string> = {
  day: "Dia",
  route: "Rota",
  sessions: "Sessões",
  page_views: "Visualizações",
  demo_opens: "Aberturas de demo",
  service: "Serviço",
  availability_pct: "Disponibilidade (%)",
  samples: "Amostras",
  kind: "Tipo",
  target: "Alvo",
  status: "Status HTTP",
  count: "Ocorrências",
  metric: "Métrica",
  p50: "p50",
  p75: "p75",
  p95: "p95",
  action: "Ação",
  title: "Título",
  version: "Versão",
  published_at: "Publicado em",
};
export function ReportsPanel({ query, canExport }: { query: string; canExport: boolean }) {
  const { pushToast } = useToast();
  const [key, setKey] = useState<string>("access");
  const [rows, setRows] = useState<Record<string, unknown>[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRows(null);
    setError(null);
    try {
      const res = await apiFetch<{ rows: Record<string, unknown>[]; total: number }>(`/api/v1/admin/reports?report=${key}&${query}`);
      setRows(res.rows);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof ApiClientError ? (err.status === 403 ? "Sem permissão para este relatório." : err.message) : "Falha ao gerar relatório.");
    }
  }, [key, query]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function exportCsv() {
    try {
      const res = await fetch(`/api/v1/admin/reports/export?report=${key}&${query}`, { credentials: "same-origin" });
      if (!res.ok) throw new Error(res.status === 403 ? "Exportação exige permissão de auditoria e MFA." : `Erro HTTP ${res.status}`);
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? `relatorio-${key}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
      pushToast({ kind: "success", title: "CSV exportado (registrado na auditoria)" });
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof Error ? err.message : "Falha na exportação." });
    }
  }

  const cols = rows?.length ? Object.keys(rows[0]) : [];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm">Relatório
          <Select value={key} onChange={(e) => setKey(e.target.value)}>
            {REPORT_OPTIONS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </Select>
        </label>
        {canExport ? <Button variant="secondary" onClick={() => void exportCsv()}>Exportar CSV</Button> : null}
      </div>
      {error ? <AlertBanner kind="error" title="Relatório indisponível" detail={error} /> : null}
      {rows === null && !error ? (
        <div aria-busy="true" aria-live="polite" className="space-y-2">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      ) : null}
      {rows && !rows.length ? <p className="rounded-md border border-dashed p-4 text-sm text-[var(--muted-foreground)]">Sem registros no período selecionado (nenhum dado fictício é exibido).</p> : null}
      {rows?.length ? (
        <div className="overflow-x-auto rounded-md border" tabIndex={0} role="region" aria-label="Tabela do relatório operacional">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">{REPORT_OPTIONS.find((r) => r.key === key)?.label}</caption>
            <thead className="bg-[var(--muted)]"><tr>{cols.map((c) => <th key={c} scope="col" className="border-b px-2.5 py-2 font-semibold">{COL_LABELS[c] ?? c}</th>)}</tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b last:border-0">
                  {cols.map((c) => (
                    <td key={c} className="px-2.5 py-2 font-mono tabular-nums">
                      {r[c] === null || r[c] === undefined ? "Suprimido / indisponível" : typeof r[c] === "number" ? r[c].toLocaleString("pt-BR") : String(r[c])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {total > rows.length ? <p className="p-2 text-xs text-[var(--muted-foreground)]">Exibindo {rows.length} de {total}; exporte o CSV para o restante.</p> : null}
        </div>
      ) : null}
    </div>
  );
}
