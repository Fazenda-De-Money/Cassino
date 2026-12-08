"use client";

import { useQuery } from "@tanstack/react-query";
import { Bell, CheckCheck, ChevronDown, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  buildRealNotifications,
  type ActivityEventLike,
  type NotificationCategory,
} from "@/lib/account/notifications";
import { playerFetch } from "@/lib/client/api";
import { cn } from "@/lib/cn";
import { formatDateTimePtBr } from "@/lib/format/fcred";
import { useUiStore } from "@/stores/ui-store";

const FILTER_OPTIONS: ReadonlyArray<{ key: "all" | NotificationCategory; label: string }> = [
  { key: "all", label: "Todas" },
  { key: "security", label: "Segurança" },
  { key: "account", label: "Conta" },
  { key: "system", label: "Sistema" },
  { key: "support", label: "Suporte" },
];

export function NotificationsSection() {
  const [filter, setFilter] = useState<"all" | NotificationCategory>("all");
  const readIds = useUiStore((s) => s.readNotificationIds);
  const dismissedIds = useUiStore((s) => s.dismissedNotificationIds);
  const markRead = useUiStore((s) => s.markNotificationRead);
  const markAllRead = useUiStore((s) => s.markAllNotificationsRead);
  const clearRead = useUiStore((s) => s.clearReadNotifications);

  const meQuery = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () =>
      playerFetch<{ authenticated: boolean; actor: { mfaEnabled?: boolean } | null }>("/api/auth/me"),
    retry: false,
  });

  const authenticated = Boolean(meQuery.data?.actor);

  const activityQuery = useQuery({
    queryKey: ["pam", "activity"],
    queryFn: () => playerFetch<{ activity: ActivityEventLike[] }>("/api/pam/activity"),
    enabled: authenticated,
    retry: false,
  });

  const sessionsQuery = useQuery({
    queryKey: ["pam", "sessions"],
    queryFn: () => playerFetch<{ sessions: Array<{ revoked_at: string | null }> }>("/api/pam/sessions"),
    enabled: authenticated,
    retry: false,
  });

  const items = useMemo(() => {
    const activeCount = (sessionsQuery.data?.sessions ?? []).filter((s) => !s.revoked_at).length;
    const base = buildRealNotifications({
      authenticated,
      mfaEnabled: meQuery.data?.actor?.mfaEnabled,
      activeSessionCount: authenticated ? activeCount : undefined,
      activity: activityQuery.data?.activity,
    });
    return base.filter((n) => !dismissedIds.includes(n.id));
  }, [authenticated, meQuery.data, sessionsQuery.data, activityQuery.data, dismissedIds]);

  const visible = useMemo(
    () => (filter === "all" ? items : items.filter((n) => n.category === filter)),
    [items, filter],
  );

  const unreadIds = items.filter((n) => !readIds.includes(n.id)).map((n) => n.id);
  const readInListIds = items.filter((n) => readIds.includes(n.id)).map((n) => n.id);

  return (
    <Card>
      <CardHeader
        title="Central de Notificações"
        subtitle="Avisos reais de segurança, alterações de conta e status de homologação."
        action={
          <div className="flex flex-wrap gap-2">
            {unreadIds.length > 0 ? (
              <Button variant="secondary" onClick={() => markAllRead(unreadIds)}>
                <CheckCheck aria-hidden="true" className="mr-1.5 h-4 w-4" />
                Marcar lidas
              </Button>
            ) : null}
            {readInListIds.length > 0 ? (
              <Button variant="ghost" onClick={() => clearRead(readInListIds)}>
                <Trash2 aria-hidden="true" className="mr-1.5 h-4 w-4" />
                Limpar lidas
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrar notificações">
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(opt.key)}
              className={cn(
                "min-h-11 rounded-full border px-3.5 text-xs font-semibold transition-colors sm:text-sm",
                active
                  ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="Nenhuma notificação nesta categoria"
          description="Somente avisos reais da sua conta e do sistema aparecem aqui."
        />
      ) : (
        <ul className="space-y-2.5">
          {visible.map((item) => {
            const isRead = readIds.includes(item.id);
            return (
              <li
                key={item.id}
                className={cn(
                  "rounded-xl border p-4 transition-colors",
                  isRead
                    ? "border-[var(--border)] bg-[var(--surface)]/70"
                    : "border-[var(--primary)]/40 bg-[var(--surface)]",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Bell aria-hidden="true" className="h-3.5 w-3.5 text-[var(--primary)]" />
                      <Badge tone={item.category === "security" ? "warning" : "primary"}>
                        {item.categoryLabel}
                      </Badge>
                      <span className="text-xs text-[var(--muted-foreground)]">
                        {item.createdAt ? formatDateTimePtBr(item.createdAt) : "Status atual"}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[var(--foreground)]">{item.title}</h3>
                    <p className="text-xs text-[var(--muted-foreground)]">{item.summary}</p>
                  </div>

                  {!isRead ? (
                    <Button variant="secondary" onClick={() => markRead(item.id)}>
                      Marcar como lida
                    </Button>
                  ) : (
                    <Badge tone="neutral">Lida</Badge>
                  )}
                </div>

                <details className="mt-2.5 text-xs text-[var(--muted-foreground)]">
                  <summary className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[var(--primary)]">
                    <span>Ver detalhes</span>
                    <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
                  </summary>
                  <div className="mt-2 space-y-2 border-t border-[var(--border)] pt-2">
                    <p>{item.detail}</p>
                    {item.actionHref && item.actionLabel ? (
                      <Link
                        href={item.actionHref}
                        className="inline-flex min-h-10 items-center font-semibold text-[var(--primary)] hover:underline"
                      >
                        {item.actionLabel}
                      </Link>
                    ) : null}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
