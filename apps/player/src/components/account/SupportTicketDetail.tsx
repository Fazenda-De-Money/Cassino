"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, Lock, Paperclip, RotateCcw, Send, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  getSupportScanStatusMeta,
  PLAYER_SERVICES_KEYS,
  SUPPORT_CATEGORY_LABELS,
  SUPPORT_PRIORITY_LABELS,
  SUPPORT_STATUS_LABELS,
  type SupportTicketDetailResponse,
  type TicketStatus,
} from "@/lib/account/player-services-client";
import { useAuthSession } from "@/lib/auth/session-query";
import { ApiClientError, playerFetch, readCsrfToken } from "@/lib/client/api";
import { formatDateTimePtBr } from "@/lib/format/fcred";
import { useUiStore } from "@/stores/ui-store";

export function SupportTicketDetail({ ticketId }: { ticketId: string }) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);
  const meQuery = useAuthSession();
  const actor = meQuery.data?.authenticated ? meQuery.data.actor : null;

  const [replyText, setReplyText] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: PLAYER_SERVICES_KEYS.ticketDetail(ticketId),
    queryFn: () => playerFetch<SupportTicketDetailResponse>(`/api/pam/support/tickets/${encodeURIComponent(ticketId)}`),
    enabled: Boolean(actor?.id),
    retry: false,
  });

  if (!actor) {
    return (
      <EmptyState
        title="Autenticação necessária"
        description="Entre na conta titular para consultar este chamado."
        action={
          <Link
            href={`/login?next=${encodeURIComponent(`/account/support/${ticketId}`)}`}
            className="inline-flex min-h-11 items-center rounded-full bg-[var(--primary)] px-5 text-sm font-bold text-[var(--primary-foreground)]"
          >
            Entrar na conta
          </Link>
        }
      />
    );
  }

  if (detailQuery.isLoading) return <Skeleton className="h-72 rounded-xl" />;

  if (detailQuery.isError || !detailQuery.data?.ticket) {
    return (
      <EmptyState
        title="Chamado não disponível"
        description={
          detailQuery.error instanceof ApiClientError
            ? detailQuery.error.message
            : "Protocolo inexistente ou pertencente a outra conta."
        }
        action={
          <Link
            href="/account/support"
            className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] px-4 text-sm font-semibold"
          >
            Voltar para meus chamados
          </Link>
        }
      />
    );
  }

  const { ticket, messages, attachments, history } = detailQuery.data;

  async function refreshDetail() {
    await queryClient.invalidateQueries({ queryKey: PLAYER_SERVICES_KEYS.ticketDetail(ticketId) });
    await queryClient.invalidateQueries({ queryKey: ["pam", "support"] });
  }

  async function handleSendReply(e: FormEvent) {
    e.preventDefault();
    if (busy || replyText.trim().length < 2) return;
    setBusy(true);
    setActionError(null);
    try {
      await playerFetch(`/api/pam/support/tickets/${encodeURIComponent(ticketId)}/messages`, {
        method: "POST",
        body: JSON.stringify({ body: replyText.trim() }),
      });
      setReplyText("");
      await refreshDetail();
      pushToast({ kind: "success", title: "Resposta enviada ao chamado" });
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : "Falha ao enviar resposta.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAttachmentUpload(e: ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0];
    if (!chosen || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const form = new FormData();
      form.set("file", chosen);
      const csrf = readCsrfToken();
      const res = await fetch(`/api/pam/support/tickets/${encodeURIComponent(ticketId)}/attachments`, {
        method: "POST",
        credentials: "same-origin",
        headers: csrf ? { "x-csrf-token": csrf } : undefined,
        body: form,
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(body.message ?? "Anexo rejeitado pelo servidor.");
      }
      await refreshDetail();
      pushToast({ kind: "success", title: "Anexo adicionado ao chamado" });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Erro ao enviar anexo.");
    } finally {
      e.target.value = "";
      setBusy(false);
    }
  }

  async function handleTransition(action: "CLOSE" | "REOPEN") {
    setBusy(true);
    setActionError(null);
    try {
      await playerFetch(`/api/pam/support/tickets/${encodeURIComponent(ticketId)}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      await refreshDetail();
      pushToast({
        kind: "success",
        title: action === "CLOSE" ? "Chamado encerrado" : "Chamado reaberto",
      });
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : "Falha ao atualizar status.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title={ticket.subject}
          subtitle={`Protocolo ${ticket.protocol_code} · ${SUPPORT_CATEGORY_LABELS[ticket.category]} · Prioridade ${SUPPORT_PRIORITY_LABELS[ticket.priority]}`}
          action={
            <div className="flex flex-wrap gap-2">
              <Badge tone={ticket.status === "CLOSED" ? "neutral" : ticket.status === "RESOLVED" ? "success" : "primary"}>
                {SUPPORT_STATUS_LABELS[ticket.status]}
              </Badge>
              <Link
                href="/account/support"
                className="inline-flex min-h-10 items-center gap-1 rounded-full border border-[var(--border)] px-3 text-xs font-semibold"
              >
                <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" /> Lista
              </Link>
            </div>
          }
        />

        {actionError ? <AlertBanner kind="error" title="Ação não concluída" detail={actionError} className="mb-4" /> : null}

        <div className="mb-4 flex flex-wrap gap-2">
          {ticket.status !== "CLOSED" ? (
            <Button variant="secondary" loading={busy} onClick={() => void handleTransition("CLOSE")}>
              <Lock aria-hidden="true" className="mr-1.5 h-4 w-4" /> Encerrar chamado
            </Button>
          ) : null}
          {(ticket.status === "CLOSED" || ticket.status === "RESOLVED") && ticket.reopened_count < 3 ? (
            <Button variant="secondary" loading={busy} onClick={() => void handleTransition("REOPEN")}>
              <RotateCcw aria-hidden="true" className="mr-1.5 h-4 w-4" /> Reabrir chamado ({3 - ticket.reopened_count} restante(s))
            </Button>
          ) : null}
        </div>

        <ul className="space-y-3" aria-label="Mensagens do chamado">
          {messages.map((msg) => {
            const isOwner = msg.sender_role === "PLAYER";
            return (
              <li
                key={msg.id}
                className={`rounded-xl border p-3.5 ${
                  isOwner
                    ? "border-[var(--primary)]/40 bg-[var(--primary)]/5"
                    : "border-[var(--border)] bg-[var(--surface)]"
                }`}
              >
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[var(--foreground)]">
                    {isOwner ? "Você" : `Equipe (${msg.sender_name})`}
                  </span>
                  <span className="text-[var(--muted-foreground)]">{formatDateTimePtBr(msg.created_at)}</span>
                </div>
                <p className="whitespace-pre-wrap text-sm text-[var(--foreground)]">{msg.body}</p>
              </li>
            );
          })}
        </ul>

        {ticket.status !== "CLOSED" ? (
          <form onSubmit={(e) => void handleSendReply(e)} className="mt-4 space-y-3 border-t border-[var(--border)] pt-4">
            <label htmlFor="ticket-reply-input" className="block text-sm font-semibold text-[var(--foreground)]">
              Enviar nova mensagem
            </label>
            <textarea
              id="ticket-reply-input"
              rows={3}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Escreva uma resposta ou detalhe adicional..."
              minLength={2}
              maxLength={4000}
              required
              className="w-full rounded-md border border-[var(--input)] bg-[var(--background)] px-3.5 py-2 text-base text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--primary)] hover:underline">
                <Paperclip aria-hidden="true" className="h-4 w-4" />
                <span>Adicionar anexo</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={(e) => void handleAttachmentUpload(e)}
                  className="hidden"
                />
              </label>
              <Button type="submit" loading={busy}>
                <Send aria-hidden="true" className="mr-1.5 h-4 w-4" /> Responder
              </Button>
            </div>
          </form>
        ) : null}
      </Card>

      <Card>
        <CardHeader title="Anexos e Histórico" subtitle="Arquivos em armazenamento privado com verificação de tipo real." />
        {attachments.length > 0 ? (
          <ul className="mb-4 space-y-2">
            {attachments.map((att) => {
              const scanMeta = getSupportScanStatusMeta(att.scan_status);
              return (
                <li
                  key={att.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-semibold text-[var(--foreground)]">{att.original_name}</p>
                      <Badge tone={scanMeta.tone}>{scanMeta.label}</Badge>
                    </div>
                    <p className="text-[var(--muted-foreground)]">
                      <span>{att.mime_type}</span> · <span>{Math.ceil(att.byte_size / 1024)} KB</span> ·{" "}
                      <span>{scanMeta.detail}</span>
                    </p>
                  </div>
                  {scanMeta.downloadAllowed ? (
                    <a
                      href={`/api/pam/support/tickets/${encodeURIComponent(ticket.id)}/attachments/${encodeURIComponent(att.id)}`}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--border)] px-3.5 font-semibold hover:border-[var(--primary)]"
                    >
                      <Download aria-hidden="true" className="h-3.5 w-3.5" /> Baixar
                    </a>
                  ) : (
                    <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--border)] px-3.5 font-semibold text-[var(--muted-foreground)]">
                      <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5" /> Em quarentena
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mb-4 text-xs text-[var(--muted-foreground)]">Nenhum anexo enviado neste protocolo.</p>
        )}

        <ul className="space-y-1.5 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted-foreground)]">
          {history.map((h) => (
            <li key={h.id}>
              {formatDateTimePtBr(h.created_at)} —{" "}
              {SUPPORT_STATUS_LABELS[h.from_status as TicketStatus] ?? h.from_status} →{" "}
              {SUPPORT_STATUS_LABELS[h.to_status as TicketStatus] ?? h.to_status}: {h.note}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
