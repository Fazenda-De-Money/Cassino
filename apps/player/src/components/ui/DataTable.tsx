import type { ReactNode } from "react";
import { EmptyState } from "./EmptyState";
import { Skeleton } from "./Skeleton";

export interface DataColumn<T> {
  key: string;
  header: string;
  align?: "left" | "right";
  render: (row: T) => ReactNode;
}

export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  loading = false,
  emptyTitle = "Nenhum registro encontrado",
  emptyDescription = "Não há itens disponíveis para exibir no momento.",
}: {
  caption: string;
  columns: DataColumn<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  if (loading) {
    return (
      <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
        <Skeleton className="h-6 w-1/3" label={`Carregando ${caption}`} />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={caption}
      className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--card)] focus-visible:outline-2 focus-visible:outline-[var(--ring)]"
    >
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-[var(--border)] bg-[var(--muted)]/70 text-xs font-semibold text-[var(--muted-foreground)]">
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={col.align === "right" ? "px-4 py-3 text-right" : "px-4 py-3 text-left"}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {rows.map((row, idx) => (
            <tr key={rowKey(row, idx)} className="hover:bg-[var(--muted)]/40">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={col.align === "right" ? "px-4 py-3 text-right align-middle" : "px-4 py-3 align-middle"}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
