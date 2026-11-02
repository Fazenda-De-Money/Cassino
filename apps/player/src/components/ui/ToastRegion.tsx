"use client";

import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { clearAllToastTimers, useUiStore } from "@/stores/ui-store";
import { useEffect } from "react";

export function ToastRegion() {
  const toasts = useUiStore((s) => s.toasts);
  const dismissToast = useUiStore((s) => s.dismissToast);

  useEffect(() => clearAllToastTimers, []);

  if (toasts.length === 0) return null;

  return (
    <div
      role="region"
      aria-label="Notificações do sistema"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const Icon = toast.kind === "success" ? CheckCircle2 : toast.kind === "error" || toast.kind === "warning" ? AlertCircle : Info;
        return (
          <div
            key={toast.id}
            className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--popover)] p-4 text-sm shadow-[var(--elev-2)]"
          >
            <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-[var(--foreground)]">{toast.title}</p>
              {toast.detail ? <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">{toast.detail}</p> : null}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label={`Dispensar notificação: ${toast.title}`}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md px-3 text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
