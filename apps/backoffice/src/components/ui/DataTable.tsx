"use client";

import type { ReactNode } from "react";
import { AlertBanner, Button, Skeleton } from "@/components/ui/primitives";

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  caption,
  loading,
  error,
  emptyText = "Nenhum registro encontrado para os filtros aplicados.",
  page = 1,
  pageSize = 20,
  total,
  onPageChange,
  rowKey,
}: {
  columns: Column<T>[];
  rows: T[];
  caption?: string;
  loading?: boolean;
  error?: string | null;
  emptyText?: string;
  page?: number;
  pageSize?: number;
  total?: number;
  onPageChange?: (nextPage: number) => void;
  rowKey: (row: T) => string;
}) {
  if (error) {
    return <AlertBanner kind="error" title="Falha ao carregar dados" detail={error} />;
  }

  if (loading) {
    return (
      <div aria-busy="true" aria-live="polite" className="space-y-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  if (rows.length === 0) {
    return <p className="rounded-md border border-dashed p-6 text-center text-sm text-[var(--muted-foreground)]">{emptyText}</p>;
  }

  const totalCount = total ?? rows.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="space-y-3" aria-busy={Boolean(loading)}>
      <div
        tabIndex={0}
        role="region"
        aria-label={caption || "Tabela de dados"}
        className="overflow-x-auto rounded-lg border"
      >
        <table className="w-full border-collapse text-left text-sm">
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead className="border-b bg-[var(--muted)]">
            <tr>
              {columns.map((c) => (
                <th key={c.key} scope="col" className="px-3 py-2.5 font-semibold text-[var(--foreground)]">
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => (
              <tr key={rowKey(row)} className="hover:bg-[var(--muted)]/40">
                {columns.map((c) => (
                  <td key={c.key} className="px-3 py-2.5 align-top">
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {onPageChange && totalPages > 1 ? (
        <div aria-live="polite" className="flex items-center justify-between gap-3 text-sm">
          <span className="text-[var(--muted-foreground)]">
            Página {page} de {totalPages} ({totalCount} registros)
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
              Anterior
            </Button>
            <Button variant="secondary" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
              Próxima
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
