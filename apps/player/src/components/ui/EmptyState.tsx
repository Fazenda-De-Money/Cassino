import type { ReactNode } from "react";
import { Inbox } from "lucide-react";

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--border)] bg-[var(--muted)]/40 px-6 py-8 text-center">
      <Inbox aria-hidden="true" className="mb-3 h-7 w-7 text-[var(--muted-foreground)]" />
      <p className="text-sm font-semibold text-[var(--foreground)]">{title}</p>
      <p className="mt-1 max-w-md text-xs text-[var(--muted-foreground)]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
