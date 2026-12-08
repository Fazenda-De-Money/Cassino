"use client";

import { useState } from "react";
import Link from "next/link";
import { useToast } from "@/components/providers/ToastProvider";
import { AlertBanner, Button, Input } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

export default function RecoverPage() {
  const { pushToast } = useToast();
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function requestReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiFetch<{ message: string }>("/api/v1/auth/password-reset/request", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setStatusMsg(res.message);
      pushToast({ kind: "info", title: "Solicitação processada" });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Erro na solicitação.");
    }
  }

  async function confirmReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiFetch<{ message: string }>("/api/v1/auth/password-reset/confirm", {
        method: "POST",
        body: JSON.stringify({ token, newPassword }),
      });
      setStatusMsg(res.message);
      setToken("");
      setNewPassword("");
      pushToast({ kind: "success", title: "Senha redefinida" });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Token inválido.");
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-semibold tracking-wider text-[var(--muted-foreground)]">
            Esmeralda Bet · Administração
          </p>
          <h1 className="mt-1 text-2xl font-semibold">Recuperação Controlada de Senha</h1>
        </div>
        <Link href="/login" className="text-sm font-medium underline">Voltar ao login administrativo</Link>
      </div>

      {statusMsg ? <AlertBanner kind="info" title="Estado" detail={statusMsg} /> : null}
      {error ? <AlertBanner kind="error" title="Falha" detail={error} /> : null}

      <div className="grid gap-6 md:grid-cols-2">
        <form onSubmit={requestReset} className="space-y-4 rounded-lg border bg-[var(--card)] p-6">
          <h2 className="text-base font-semibold">1. Solicitar Token</h2>
          <p className="text-xs text-[var(--muted-foreground)]">
            Resposta pública uniforme para prevenir enumeração de contas.
          </p>
          <div>
            <label htmlFor="rec-email" className="mb-1 block text-xs font-medium">E-mail sintético</label>
            <Input id="rec-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <Button type="submit" className="w-full">Solicitar Redefinição</Button>
        </form>

        <form onSubmit={confirmReset} className="space-y-4 rounded-lg border bg-[var(--card)] p-6">
          <h2 className="text-base font-semibold">2. Confirmar Nova Senha</h2>
          <p className="text-xs text-[var(--muted-foreground)]">
            Token de uso único (TTL 15 min). Todas as sessões ativas serão revogadas.
          </p>
          <div>
            <label htmlFor="rec-token" className="mb-1 block text-xs font-medium">Token</label>
            <Input id="rec-token" required value={token} onChange={(e) => setToken(e.target.value)} />
          </div>
          <div>
            <label htmlFor="rec-pw" className="mb-1 block text-xs font-medium">Nova senha forte</label>
            <Input id="rec-pw" type="password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </div>
          <Button type="submit" className="w-full">Redefinir Senha</Button>
        </form>
      </div>
    </main>
  );
}
