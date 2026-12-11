"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Bell, CheckCheck, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/FormFields";
import {
  fetchNotifications,
  markAllNotificationsRead,
  NOTIFICATION_TYPE_LABELS,
  type OperationalNotificationType,
  PLAYER_SERVICES_KEYS,
  updateNotificationStatus,
} from "@/lib/account/player-services-client";
import { useAuthSession } from "@/lib/auth/session-query";
import { cn } from "@/lib/cn";
import { formatDateTimePtBr } from "@/lib/format/fcred";
import { useUiStore } from "@/stores/ui-store";

const STATUS_TABS: ReadonlyArray<{ key: "" | "UNREAD" | "READ" | "ARCHIVED"; label: string }> = [
  { key: "", label: "Ativas" },
  { key: "UNREAD", label: "Não lidas" },
  { key: "READ", label: "Lidas" },
  { key: "ARCHIVED", label: "Arquivadas" },
];

export function NotificationsSection() {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);
  const meQuery = useAuthSession();
  const actor = meQuery.data?.authenticated ? meQuery.data.actor : null;

  const [statusFilter, setStatusFilter] = useState<"" | "UNREAD" | "READ" | "ARCHIVED">("");
  const [typeFilter, setTypeFilter] = useState<"" | OperationalNotificationType>("");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);

  const notifQuery = useQuery({
    queryKey: PLAYER_SERVICES_KEYS.notifications(statusFilter || undefined, typeFilter || undefined, page),
    queryFn: () =>
      fetchNotifications({
        status: statusFilter || undefined,
        type: typeFilter || undefined,
        page,
        pageSize: 10,
      }),
    enabled: Boolean(actor?.id),
    retry: false,
  });

  async function refreshAll() {
    await queryClient.invalidateQueries({ queryKey: ["pam", "notifications"] });
  }

  async function handleStatus(id: string, status: "READ" | "ARCHIVED") {
    setBusyId(id);
    try {
      await updateNotificationStatus(id, status);
      await refreshAll();
    } catch (err) {
      pushToast({ kind: "error", title: "Falha ao atualizar notificação", detail: err instanceof Error ? err.message : undefined });
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    setBusyId("ALL");
    try {
      await markAllNotificationsRead();
      await refreshAll();
      pushToast({ kind: "success", title: "Todas as notificações marcadas como lidas" });
    } catch (err) {
      pushToast({ kind: "error", title: "Falha ao marcar notificações", detail: err instanceof Error ? err.message : undefined });
    } finally {
      setBusyId(null);
    }
  }

  if (!actor) {
    return (
      <Card>
        <CardHeader
          title="Central de Notificações"
          subtitle="Avisos operacionais de chamados, segurança e atualizações reais da conta."
        />
        <EmptyState
          title="Entre para visualizar suas notificações"
          description="Somente avisos reais vinculados à sua conta autenticada aparecem nesta central. Não enviamos promoções comerciais."
          action={
            <Link
              href="/login?next=/account/notifications"
              className="inline-flex min-h-11 items-center rounded-full bg-[var(--primary)] px-5 text-sm font-bold text-[var(--primary-foreground)]"
            >
              Entrar na conta
            </Link>
          }
        />
      </Card>
    );
  }

  const data = notifQuery.data;
  const items = data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / (data?.pageSize ?? 10)));

  return (
    <Card>
      <CardHeader
        title="Central de Notificações"
        subtitle={`Não lidas: ${data?.unreadCount ?? 0} · Somente eventos operacionais e de suporte.`}
        action={
          (data?.unreadCount ?? 0) > 0 ? (
            <Button variant="secondary" loading={busyId === "ALL"} onClick={() => void handleMarkAllRead()}>
              <CheckCheck aria-hidden="true" className="mr-1.5 h-4 w-4" />
              Marcar todas como lidas
            </Button>
          ) : null
        }
      />

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrar por status">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key || "active"}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setStatusFilter(tab.key);
                  setPage(1);
                }}
                className={cn(
                  "min-h-11 rounded-full border px-3.5 text-xs font-semibold transition-colors sm:text-sm",
                  active
                    ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--accent-gold)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="w-full sm:w-64">
          <Select
            label="Tipo operacional"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as "" | OperationalNotificationType);
              setPage(1);
            }}
          >
            <option value="">Todos os tipos</option>
            {Object.entries(NOTIFICATION_TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {notifQuery.isError ? (
        <AlertBanner
          kind="error"
          title="Não foi possível carregar as notificações"
          detail={notifQuery.error instanceof Error ? notifQuery.error.message : "Erro inesperado."}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="Nenhuma notificação nesta visualização"
          description="Respostas do suporte, atualizações de chamados e alterações de segurança aparecerão aqui."
        />
      ) : (
        <div className="space-y-4">
          <ul className="space-y-2.5">
            {items.map((item) => {
              const unread = item.status === "UNREAD";
              return (
                <li
                  key={item.id}
                  className={cn(
                    "rounded-xl border p-4 transition-colors",
                    unread ? "border-[var(--primary)]/45 bg-[var(--surface)]" : "border-[var(--border)] bg-[var(--surface)]/70",
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Bell aria-hidden="true" className="h-3.5 w-3.5 text-[var(--primary)]" />
                        <Badge tone={item.type === "SECURITY_CHANGE" ? "warning" : "primary"}>
                          {NOTIFICATION_TYPE_LABELS[item.type] ?? item.type}
                        </Badge>
                        {unread ? <Badge tone="success">Nova</Badge> : null}
                        <span className="text-xs text-[var(--muted-foreground)]">{formatDateTimePtBr(item.created_at)}</span>
                      </div>
                      <h3 className="text-sm font-bold text-[var(--foreground)]">{item.title}</h3>
                      <p className="text-xs text-[var(--muted-foreground)]">{item.body}</p>
                      {item.href ? (
                        <Link
                          href={item.href}
                          className="inline-flex min-h-10 items-center text-xs font-semibold text-[var(--primary)] hover:underline"
                        >
                          Abrir detalhe
                        </Link>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {unread ? (
                        <Button
                          variant="secondary"
                          loading={busyId === item.id}
                          onClick={() => void handleStatus(item.id, "READ")}
                        >
                          Marcar lida
                        </Button>
                      ) : null}
                      {item.status !== "ARCHIVED" ? (
                        <Button
                          variant="ghost"
                          loading={busyId === item.id}
                          onClick={() => void handleStatus(item.id, "ARCHIVED")}
                        >
                          <Archive aria-hidden="true" className="mr-1 h-4 w-4" />
                          Arquivar
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs">
              <span className="text-[var(--muted-foreground)]">
                Página {page} de {totalPages}
              </span>
              <div className="flex gap-2">
                <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  <ChevronLeft aria-hidden="true" className="mr-1 h-4 w-4" /> Anterior
                </Button>
                <Button variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                  Próxima <ChevronRight aria-hidden="true" className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </Card>
  );
}
