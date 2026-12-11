"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Paperclip, Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/FormFields";
import {
  SUPPORT_CATEGORY_LABELS,
  SUPPORT_PRIORITY_LABELS,
  type TicketCategory,
  type TicketPriority,
} from "@/lib/account/player-services-client";
import { useAuthSession } from "@/lib/auth/session-query";
import { ApiClientError, playerFetch, readCsrfToken } from "@/lib/client/api";
import { useUiStore } from "@/stores/ui-store";

const ALLOWED_ATTACHMENT_MIMES = new Set(["image/png", "image/jpeg", "image/webp", "application/pdf"]);
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

export function SupportNewTicketForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);
  const meQuery = useAuthSession();
  const actor = meQuery.data?.authenticated ? meQuery.data.actor : null;

  const [category, setCategory] = useState<TicketCategory>("TECHNICAL_ERROR");
  const [priority, setPriority] = useState<TicketPriority>("MEDIUM");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!actor) {
    return (
      <EmptyState
        title="Entre na conta para abrir um chamado"
        description="A identificação do titular vem da sua sessão autenticada."
        action={
          <Link
            href="/login?next=/account/support/new"
            className="inline-flex min-h-11 items-center rounded-full bg-[var(--primary)] px-5 text-sm font-bold text-[var(--primary-foreground)]"
          >
            Entrar na conta
          </Link>
        }
      />
    );
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const chosen = e.target.files?.[0];
    if (!chosen) {
      setFile(null);
      return;
    }
    if (chosen.type.includes("svg") || !ALLOWED_ATTACHMENT_MIMES.has(chosen.type)) {
      setError("Anexo rejeitado: use somente PNG, JPEG, WebP ou PDF sem scripts.");
      e.target.value = "";
      setFile(null);
      return;
    }
    if (chosen.size > MAX_ATTACHMENT_BYTES) {
      setError("O anexo excede o limite de 5 MB.");
      e.target.value = "";
      setFile(null);
      return;
    }
    setFile(chosen);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (subject.trim().length < 5) {
      setError("Informe um assunto com pelo menos 5 caracteres.");
      return;
    }
    if (message.trim().length < 10) {
      setError("Descreva o ocorrido com pelo menos 10 caracteres.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const created = await playerFetch<{ ticket: { ticket: { id: string } } }>("/api/pam/support/tickets", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({
          category,
          priority,
          subject: subject.trim(),
          message: message.trim(),
          idempotencyKey,
        }),
      });
      const ticketId = created.ticket.ticket.id;

      if (file) {
        const form = new FormData();
        form.set("file", file);
        const csrf = readCsrfToken();
        const uploadRes = await fetch(`/api/pam/support/tickets/${encodeURIComponent(ticketId)}/attachments`, {
          method: "POST",
          credentials: "same-origin",
          headers: csrf ? { "x-csrf-token": csrf } : undefined,
          body: form,
        });
        if (!uploadRes.ok) {
          const errPayload = (await uploadRes.json().catch(() => ({}))) as { message?: string };
          pushToast({
            kind: "warning",
            title: "Chamado aberto, mas anexo não foi aceito",
            detail: errPayload.message ?? "Você pode tentar anexar novamente dentro do chamado.",
          });
        }
      }

      await queryClient.invalidateQueries({ queryKey: ["pam", "support"] });
      pushToast({ kind: "success", title: "Chamado registrado com sucesso" });
      router.push(`/account/support/${ticketId}`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Não foi possível abrir o chamado.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Abrir Novo Chamado"
        subtitle="Descreva sua solicitação e anexe capturas ou comprovantes demonstrativos se necessário."
        action={
          <Link
            href="/account/support"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--border)] px-4 text-sm font-semibold text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Voltar
          </Link>
        }
      />

      {error ? <AlertBanner kind="error" title="Revise o formulário" detail={error} className="mb-4" /> : null}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Categoria" value={category} onChange={(e) => setCategory(e.target.value as TicketCategory)}>
            {Object.entries(SUPPORT_CATEGORY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>

          <Select label="Prioridade" value={priority} onChange={(e) => setPriority(e.target.value as TicketPriority)}>
            {Object.entries(SUPPORT_PRIORITY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </div>

        <Input
          label="Assunto"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Ex.: Erro ao atualizar avatar ou dúvida sobre sessão MFA"
          minLength={5}
          maxLength={140}
          required
        />

        <div className="space-y-1.5">
          <label htmlFor="support-new-message" className="block text-sm font-semibold text-[var(--foreground)]">
            Descrição detalhada
          </label>
          <textarea
            id="support-new-message"
            rows={5}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Explique o que aconteceu, em qual rota e o horário aproximado..."
            minLength={10}
            maxLength={4000}
            required
            className="w-full rounded-md border border-[var(--input)] bg-[var(--background)] px-3.5 py-2.5 text-base text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-[var(--primary)] focus:outline-none"
          />
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/70 p-3.5 text-xs">
          <label className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[var(--foreground)]">
            <span className="inline-flex items-center gap-1.5">
              <Paperclip aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
              Anexo opcional (PNG, JPEG, WebP ou PDF até 5 MB)
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              onChange={handleFileChange}
              className="text-xs text-[var(--muted-foreground)]"
            />
          </label>
          <p className="mt-1.5 text-[var(--muted-foreground)]">
            Anexos ficam isolados em quarentena operacional (sem antivírus automático ativo no ambiente local).
          </p>
        </div>

        <Button type="submit" loading={busy}>
          <Send aria-hidden="true" className="mr-1.5 h-4 w-4" />
          Enviar chamado
        </Button>
      </form>
    </Card>
  );
}
