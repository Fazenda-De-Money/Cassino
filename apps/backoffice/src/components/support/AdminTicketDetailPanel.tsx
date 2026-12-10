"use client";

import { useState, type FormEvent } from "react";
import { Download, Lock, Send, ShieldAlert } from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";
import { AlertBanner, Badge, Button, Input, SectionPanel, Select, Textarea } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

export interface AdminOperator {
  id: string;
  display_name: string;
  role: string;
}

export interface AdminTicketDetailData {
  ticket: {
    id: string;
    protocol_code: string;
    user_display_name: string;
    user_email_masked: string;
    category: string;
    subject: string;
    status: string;
    priority: string;
    assigned_to: string | null;
    assignee_name: string | null;
    reopened_count: number;
    created_at: string;
    updated_at: string;
  };
  messages: Array<{
    id: string;
    sender_role: string;
    sender_name: string;
    body: string;
    is_internal: number;
    created_at: string;
  }>;
  attachments: Array<{
    id: string;
    original_name: string;
    mime_type: string;
    byte_size: number;
    scan_status: string;
    quarantine_status: string;
    created_at: string;
  }>;
  history: Array<{
    id: string;
    from_status: string;
    to_status: string;
    changed_by_role: string;
    note: string;
    created_at: string;
  }>;
}

const STATUS_OPTIONS = [
  { value: "OPEN", label: "Aberto" },
  { value: "IN_PROGRESS", label: "Em atendimento" },
  { value: "WAITING_USER", label: "Aguardando usuário" },
  { value: "RESOLVED", label: "Resolvido" },
  { value: "CLOSED", label: "Encerrado" },
];

const PRIORITY_OPTIONS = [
  { value: "LOW", label: "Baixa" },
  { value: "MEDIUM", label: "Média" },
  { value: "HIGH", label: "Alta" },
  { value: "URGENT", label: "Urgente" },
];

export function AdminTicketDetailPanel({
  detail,
  operators,
  onReload,
}: {
  detail: AdminTicketDetailData;
  operators: AdminOperator[];
  onReload: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const { ticket, messages, attachments, history } = detail;

  const [status, setStatus] = useState(ticket.status);
  const [priority, setPriority] = useState(ticket.priority);
  const [assignedTo, setAssignedTo] = useState(ticket.assigned_to ?? "");
  const [metaNote, setMetaNote] = useState("");
  const [publicReply, setPublicReply] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleUpdateMeta(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/support/tickets/${encodeURIComponent(ticket.id)}`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          priority,
          assignedTo: assignedTo || null,
          note: metaNote.trim() || undefined,
        }),
      });
      setMetaNote("");
      await onReload();
      pushToast({ kind: "success", title: "Chamado atualizado" });
    } catch (err) {
      pushToast({
        kind: "error",
        title: "Falha ao atualizar chamado",
        detail: err instanceof ApiClientError ? err.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSendMessage(isInternal: boolean, e: FormEvent) {
    e.preventDefault();
    const text = isInternal ? internalNote.trim() : publicReply.trim();
    if (busy || text.length < 2) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/support/tickets/${encodeURIComponent(ticket.id)}/messages`, {
        method: "POST",
        body: JSON.stringify({ body: text, isInternal }),
      });
      if (isInternal) setInternalNote("");
      else setPublicReply("");
      await onReload();
      pushToast({
        kind: "success",
        title: isInternal ? "Nota interna registrada" : "Resposta enviada ao usuário",
      });
    } catch (err) {
      pushToast({
        kind: "error",
        title: "Falha ao registrar mensagem",
        detail: err instanceof ApiClientError ? err.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionPanel
      title={`${ticket.protocol_code} — ${ticket.subject}`}
      subtitle={`Solicitante: ${ticket.user_display_name} (${ticket.user_email_masked}) · Categoria: ${ticket.category}`}
      action={<Badge tone={ticket.status === "RESOLVED" ? "success" : "info"}>{ticket.status}</Badge>}
    >
      <form onSubmit={(e) => void handleUpdateMeta(e)} className="mb-6 grid gap-3 rounded-lg border bg-[var(--muted)]/30 p-3 md:grid-cols-4">
        <label className="block space-y-1 text-xs font-medium">
          <span>Status</span>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </label>
        <label className="block space-y-1 text-xs font-medium">
          <span>Prioridade</span>
          <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
            {PRIORITY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </label>
        <label className="block space-y-1 text-xs font-medium">
          <span>Responsável</span>
          <Select value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
            <option value="">Não atribuído</option>
            {operators.map((op) => (
              <option key={op.id} value={op.id}>
                {op.display_name} ({op.role})
              </option>
            ))}
          </Select>
        </label>
        <div className="flex items-end gap-2">
          <label className="block flex-1 space-y-1 text-xs font-medium">
            <span>Justificativa</span>
            <Input
              value={metaNote}
              onChange={(e) => setMetaNote(e.target.value)}
              placeholder="Motivo da atualização"
            />
          </label>
          <Button type="submit" disabled={busy}>
            Aplicar
          </Button>
        </div>
      </form>

      <div className="mb-6 space-y-2">
        <h3 className="text-sm font-semibold">Histórico de mensagens & notas internas</h3>
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-md border p-3 text-sm ${
              m.is_internal === 1
                ? "border-amber-500/40 bg-amber-500/10"
                : m.sender_role === "PLAYER"
                  ? "border-[var(--border)] bg-[var(--background)]"
                  : "border-emerald-500/30 bg-emerald-500/5"
            }`}
          >
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold">{m.sender_name} ({m.sender_role})</span>
                {m.is_internal === 1 ? (
                  <Badge tone="warning">Nota interna (não visível ao Player)</Badge>
                ) : null}
              </div>
              <span className="text-[var(--muted-foreground)]">{new Date(m.created_at).toLocaleString("pt-BR")}</span>
            </div>
            <p className="whitespace-pre-wrap">{m.body}</p>
          </div>
        ))}
      </div>

      <div className="mb-6 grid gap-4 md:grid-cols-2">
        <form onSubmit={(e) => void handleSendMessage(false, e)} className="space-y-2 rounded-lg border p-3">
          <h4 className="text-sm font-semibold">Resposta pública ao Player</h4>
          <label className="block space-y-1 text-xs font-medium">
            <span>Mensagem visível ao solicitante</span>
            <Textarea
              rows={3}
              value={publicReply}
              onChange={(e) => setPublicReply(e.target.value)}
              placeholder="Escreva a resposta operacional que notificará o usuário..."
              required
            />
          </label>
          <Button type="submit" disabled={busy}>
            <Send className="mr-1.5 h-4 w-4" /> Enviar resposta ao usuário
          </Button>
        </form>

        <form onSubmit={(e) => void handleSendMessage(true, e)} className="space-y-2 rounded-lg border border-amber-500/40 p-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-sm font-semibold">
              <Lock className="h-4 w-4 text-amber-400" /> Nota interna da equipe
            </h4>
            <Badge tone="warning">Restrita ao Backoffice</Badge>
          </div>
          <AlertBanner
            kind="warning"
            title="Visível apenas no Backoffice — nunca enviada ao Player"
          />
          <label className="block space-y-1 text-xs font-medium">
            <span>Anotação interna</span>
            <Textarea
              rows={2}
              value={internalNote}
              onChange={(e) => setInternalNote(e.target.value)}
              placeholder="Registro interno de triagem, correlação ou escalonamento..."
              required
            />
          </label>
          <Button type="submit" variant="secondary" disabled={busy}>
            Registrar nota interna
          </Button>
        </form>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h4 className="mb-2 text-sm font-semibold">Anexos ({attachments.length})</h4>
          {attachments.length === 0 ? (
            <p className="text-xs text-[var(--muted-foreground)]">Nenhum anexo enviado.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {attachments.map((att) => (
                <li key={att.id} className="flex items-center justify-between gap-2 rounded border p-2">
                  <div>
                    <p className="font-medium">{att.original_name}</p>
                    <p className="flex items-center gap-1 text-[var(--muted-foreground)]">
                      {att.mime_type} · {Math.ceil(att.byte_size / 1024)} KB ·
                      <ShieldAlert className="h-3 w-3 text-amber-400" /> {att.scan_status}
                    </p>
                  </div>
                  <a
                    href={`/api/v1/admin/support/tickets/${encodeURIComponent(ticket.id)}/attachments/${encodeURIComponent(att.id)}`}
                    className="inline-flex items-center gap-1 rounded border px-2.5 py-1 font-medium hover:bg-[var(--muted)]"
                  >
                    <Download className="h-3.5 w-3.5" /> Baixar
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h4 className="mb-2 text-sm font-semibold">Trilha de status</h4>
          <ul className="space-y-1 text-xs text-[var(--muted-foreground)]">
            {history.map((h) => (
              <li key={h.id}>
                {new Date(h.created_at).toLocaleString("pt-BR")} — {h.from_status} → {h.to_status} ({h.note})
              </li>
            ))}
          </ul>
        </div>
      </div>
    </SectionPanel>
  );
}
