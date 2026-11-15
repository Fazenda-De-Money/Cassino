"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

export interface ToastItem {
  id: string;
  kind: "success" | "error" | "info";
  title: string;
  detail?: string;
}

interface ToastCtx {
  pushToast: (toast: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastCtx>({ pushToast: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    const map = timersRef.current;
    return () => {
      for (const timer of map.values()) clearTimeout(timer);
      map.clear();
    };
  }, []);

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      const timer = setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
      timersRef.current.set(id, timer);
    },
    [],
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className="rounded-lg border bg-[var(--card)] p-3 shadow-md"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold">
                {t.kind === "error" ? "Erro: " : t.kind === "success" ? "OK: " : ""}
                {t.title}
              </p>
              <button
                type="button"
                aria-label="Fechar notificação"
                onClick={() => dismiss(t.id)}
                className="min-h-11 min-w-11 -my-2 -mr-2 rounded px-2 text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              >
                Fechar
              </button>
            </div>
            {t.detail ? <p className="mt-1 text-xs text-[var(--muted-foreground)]">{t.detail}</p> : null}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
