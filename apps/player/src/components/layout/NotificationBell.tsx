"use client";

import { QueryClientContext, useQuery } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import Link from "next/link";
import { useContext, useMemo, useState } from "react";
import type { ShellSessionActor } from "@/components/layout/shell-contracts";
import { Dropdown } from "@/components/ui/Dropdown";
import { IconButton } from "@/components/ui/IconButton";
import { playerFetch } from "@/lib/client/api";
import {
  buildRealNotifications,
  type ActivityEventLike,
  type NotificationCategory,
} from "@/lib/account/notifications";
import { useUiStore } from "@/stores/ui-store";

export function NotificationBell({ actor }: { actor: ShellSessionActor | null }) {
  const hasQueryClient = useContext(QueryClientContext) !== undefined;
  return hasQueryClient ? <NotificationBellConnected actor={actor} /> : <NotificationBellView actor={actor} />;
}

function NotificationBellConnected({ actor }: { actor: ShellSessionActor | null }) {
  const [open, setOpen] = useState(false);

  const activityQuery = useQuery({
    queryKey: ["notifications", "activity", actor?.id ?? "anon"],
    queryFn: () => playerFetch<{ activity: ActivityEventLike[] }>("/api/pam/activity"),
    enabled: Boolean(actor) && open,
    retry: false,
    staleTime: 30_000,
  });

  return (
    <NotificationBellView
      actor={actor}
      activity={activityQuery.data?.activity}
      open={open}
      setOpen={setOpen}
    />
  );
}

function NotificationBellView({
  actor,
  activity,
  open: controlledOpen,
  setOpen: setControlledOpen,
}: {
  actor: ShellSessionActor | null;
  activity?: ActivityEventLike[];
  open?: boolean;
  setOpen?: (next: boolean | ((prev: boolean) => boolean)) => void;
}) {
  const [localOpen, setLocalOpen] = useState(false);
  const open = controlledOpen ?? localOpen;
  const setOpen = setControlledOpen ?? setLocalOpen;
  const [cat, setCat] = useState<"all" | NotificationCategory>("all");

  const readIds = useUiStore((s) => s.readNotificationIds);
  const dismissedIds = useUiStore((s) => s.dismissedNotificationIds);
  const markRead = useUiStore((s) => s.markNotificationRead);
  const markAllRead = useUiStore((s) => s.markAllNotificationsRead);

  const notifications = useMemo(() => {
    const all = buildRealNotifications({
      authenticated: Boolean(actor),
      activity,
    });
    return all.filter((n) => !dismissedIds.includes(n.id));
  }, [actor, activity, dismissedIds]);

  const unreadCount = notifications.filter((n) => !readIds.includes(n.id)).length;
  const visible = cat === "all" ? notifications : notifications.filter((n) => n.category === cat);

  return (
    <Dropdown
      open={open}
      onClose={() => setOpen(false)}
      label="Notificações"
      panelClassName="w-[340px] max-w-[92vw] p-3"
      trigger={
        <div className="relative">
          <IconButton
            data-testid="notifications-trigger"
            label={unreadCount > 0 ? `Notificações (${unreadCount} não lidas)` : "Notificações"}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            icon={<Bell aria-hidden="true" className="h-4 w-4" />}
          />
          {unreadCount > 0 ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[10px] font-bold text-[var(--primary-foreground)]"
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          ) : null}
        </div>
      }
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
        <strong className="text-sm font-bold text-[var(--foreground)]">Notificações</strong>
        {unreadCount > 0 ? (
          <button
            type="button"
            onClick={() => markAllRead(notifications.map((n) => n.id))}
            className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--surface)]"
          >
            <CheckCheck aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Marcar lidas</span>
          </button>
        ) : null}
      </div>

      <div className="mt-2 flex flex-wrap gap-1">
        {(
          [
            { key: "all", label: "Todas" },
            { key: "security", label: "Segurança" },
            { key: "account", label: "Conta" },
            { key: "system", label: "Sistema" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setCat(tab.key)}
            className={`min-h-8 rounded-full px-2.5 text-xs font-semibold ${
              cat === tab.key
                ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                : "bg-[var(--surface)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <ul className="mt-2 max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
        {visible.length === 0 ? (
          <li className="py-5 text-center text-xs text-[var(--muted-foreground)]">
            Nenhuma notificação nesta categoria.
          </li>
        ) : (
          visible.slice(0, 6).map((item) => {
            const isRead = readIds.includes(item.id);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => markRead(item.id)}
                  className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    isRead
                      ? "border-[var(--border)] bg-[var(--surface)] opacity-80"
                      : "border-[var(--primary)]/45 bg-[var(--card)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--accent-gold)]">
                      {item.categoryLabel}
                    </span>
                    {!isRead ? <span className="h-2 w-2 rounded-full bg-[var(--primary)]" /> : null}
                  </div>
                  <p className="mt-0.5 text-xs font-bold text-[var(--foreground)]">{item.title}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">{item.summary}</p>
                </button>
              </li>
            );
          })
        )}
      </ul>

      <div className="mt-2 border-t border-[var(--border)] pt-2 text-center">
        <Link
          href="/account/notifications"
          onClick={() => setOpen(false)}
          className="inline-flex min-h-10 w-full items-center justify-center rounded-lg text-xs font-bold text-[var(--primary)] hover:bg-[var(--surface)]"
        >
          Abrir central de notificações
        </Link>
      </div>
    </Dropdown>
  );
}
