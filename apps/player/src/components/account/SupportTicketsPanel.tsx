"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, LifeBuoy, MessageSquare, Paperclip, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/FormFields";
import {
  PLAYER_SERVICES_KEYS,
  SUPPORT_CATEGORY_LABELS,
  SUPPORT_PRIORITY_LABELS,
  SUPPORT_STATUS_LABELS,
  type SupportTicketSummary,
  type TicketCategory,
  type TicketStatus,
} from "@/lib/account/player-services-client";
import { useAuthSession } from "@/lib/auth/session-query";
import { playerFetch } from "@/lib/client/api";
import { formatDateTimePtBr } from "@/lib/format/fcred";

function statusTone(status: TicketStatus): "neutral" | "primary" | "warning" | "success" | "danger" {
  if (status === "OPEN") return "primary";
  if (status === "WAITING_USER") return "warning";
  if (status === "RESOLVED") return "success";
  return "neutral";
}

export function SupportTicketsPanel() {
  const meQuery = useAuthSession();
  const actor = meQuery.data?.authenticated ? meQuery.data.actor : null;

  const [status, setStatus] = useState<"" | TicketStatus>("");
  const [category, setCategory] = useState<"" | TicketCategory>("");
  const [page, setPage] = useState(1);

  const ticketsQuery = useQuery({
    queryKey: PLAYER_SERVICES_KEYS.tickets(status || undefined, category || undefined, page),
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), pageSize: "8" });
      if (status) qs.set("status", status);
      if (category) qs.set("category", category);
      return playerFetch<{ items: SupportTicketSummary[]; page: number; pageSize: number; total: number }>(
        `/api/pam/support/tickets?${qs.toString()}`,
      );
    },
    enabled: Boolean(actor?.id),
    retry: false,
  });

  if (!actor) {
    return (
      <Card>
        <CardHeader
          title="Meus Chamados de Suporte"
          subtitle="Abertura, acompanhamento, anexos e histórico vinculados à sua conta."
        />
        <EmptyState
          title="Entre para abrir ou acompanhar chamados"
          description="Somente você e os operadores autorizados têm acesso aos protocolos da sua conta."
          action={
            <Link
              href="/login?next=/account/support"
              className="inline-flex min-h-11 items-center rounded-full bg-[var(--primary)] px-5 text-sm font-bold text-[var(--primary-foreground)]"
            >
              Entrar na conta
            </Link>
          }
        />
      </Card>
    );
  }

  const data = ticketsQuery.data;
  const items = data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / (data?.pageSize ?? 8)));

  return (
    <Card>
      <CardHeader
        title="Meus Chamados de Suporte"
        subtitle={`${data?.total ?? 0} protocolo(s) registrado(s) nesta conta.`}
        action={
          <Link
            href="/account/support/new"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--primary)] px-4 text-sm font-bold text-[var(--primary-foreground)] hover:brightness-110"
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            <span>Novo chamado</span>
          </Link>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Select
          label="Filtrar por status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as "" | TicketStatus);
            setPage(1);
          }}
        >
          <option value="">Todos os status</option>
          {Object.entries(SUPPORT_STATUS_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>
        <Select
          label="Filtrar por categoria"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value as "" | TicketCategory);
            setPage(1);
          }}
        >
          <option value="">Todas as categorias</option>
          {Object.entries(SUPPORT_CATEGORY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      {ticketsQuery.isError ? (
        <AlertBanner
          kind="error"
          title="Falha ao consultar chamados"
          detail={ticketsQuery.error instanceof Error ? ticketsQuery.error.message : "Erro inesperado."}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="Nenhum chamado encontrado"
          description="Use o botão Novo chamado para registrar dúvidas de acesso, segurança, privacidade ou erros técnicos."
          action={
            <Link
              href="/account/support/new"
              className="inline-flex min-h-11 items-center rounded-full border border-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary)]"
            >
              Abrir primeiro chamado
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          <ul className="space-y-2.5">
            {items.map((ticket) => (
              <li key={ticket.id}>
                <Link
                  href={`/account/support/${ticket.id}`}
                  className="block rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 transition-colors hover:border-[var(--primary)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <LifeBuoy aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
                      <span className="font-mono text-xs font-bold text-[var(--foreground)]">
                        {ticket.protocol_code}
                      </span>
                      <Badge tone={statusTone(ticket.status)}>{SUPPORT_STATUS_LABELS[ticket.status]}</Badge>
                      <Badge tone="neutral">{SUPPORT_CATEGORY_LABELS[ticket.category]}</Badge>
                    </div>
                    <span className="text-xs text-[var(--muted-foreground)]">
                      Prioridade {SUPPORT_PRIORITY_LABELS[ticket.priority]} · {formatDateTimePtBr(ticket.updated_at)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-bold text-[var(--foreground)]">{ticket.subject}</p>
                  <div className="mt-2 flex items-center gap-4 text-xs text-[var(--muted-foreground)]">
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare aria-hidden="true" className="h-3.5 w-3.5" />
                      {ticket.message_count ?? 1} mensagem(ns)
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Paperclip aria-hidden="true" className="h-3.5 w-3.5" />
                      {ticket.attachment_count ?? 0} anexo(s)
                    </span>
                  </div>
                </Link>
              </li>
            ))}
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
