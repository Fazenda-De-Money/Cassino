"use client";

import { useState } from "react";
import { Button, Input, Textarea } from "@/components/ui/primitives";

export function ConfirmActionModal({
  open,
  title,
  description,
  confirmLabel = "Confirmar ação",
  requireJustification = true,
  requireConfirmWord,
  danger = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  requireJustification?: boolean;
  requireConfirmWord?: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: (justification: string) => Promise<void> | void;
}) {
  const [justification, setJustification] = useState("");
  const [typedWord, setTypedWord] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const wordOk = !requireConfirmWord || typedWord.trim() === requireConfirmWord;
  const justOk = !requireJustification || justification.trim().length >= 10;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!wordOk || !justOk) return;
    setBusy(true);
    try {
      await onConfirm(justification.trim());
      setJustification("");
      setTypedWord("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-4 rounded-lg border bg-[var(--card)] p-6 shadow-xl"
      >
        <h3 id="confirm-modal-title" className="text-lg font-semibold">
          {title}
        </h3>
        <p className="text-sm text-[var(--muted-foreground)]">{description}</p>

        {requireJustification ? (
          <div>
            <label htmlFor="modal-justification" className="mb-1 block text-xs font-medium">
              Justificativa auditável (mín. 10 caracteres)
            </label>
            <Textarea
              id="modal-justification"
              required
              minLength={10}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Descreva o motivo operacional ou regulatório..."
            />
          </div>
        ) : null}

        {requireConfirmWord ? (
          <div>
            <label htmlFor="modal-confirm-word" className="mb-1 block text-xs font-medium">
              Digite <span className="font-mono font-semibold">{requireConfirmWord}</span> para confirmar
            </label>
            <Input
              id="modal-confirm-word"
              required
              value={typedWord}
              onChange={(e) => setTypedWord(e.target.value)}
            />
          </div>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" variant={danger ? "danger" : "primary"} disabled={busy || !wordOk || !justOk}>
            {busy ? "Processando..." : confirmLabel}
          </Button>
        </div>
      </form>
    </div>
  );
}
