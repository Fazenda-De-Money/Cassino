"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useToast } from "@/components/providers/ToastProvider";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, Button, Input, SectionPanel } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import type { AuthenticatedActor } from "@/lib/types";

interface SessionRow {
  id: string;
  user_agent_label: string;
  ip_hash: string;
  mfa_verified: number;
  last_active_at: string;
  revoked_at: string | null;
  revoked_reason: string | null;
  isCurrent: boolean;
}

function SessionsContent({ actor }: { actor: AuthenticatedActor }) {
  const { pushToast } = useToast();
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ sessions: SessionRow[] }>("/api/v1/pam/sessions");
      setSessions(res.sessions);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function revokeOne(id: string) {
    try {
      await apiFetch(`/api/v1/pam/sessions/${id}`, { method: "DELETE" });
      pushToast({ kind: "success", title: "Sessão revogada" });
      load();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Erro" });
    }
  }

  async function revokeAllOthers() {
    try {
      const res = await apiFetch<{ revokedCount: number }>("/api/v1/pam/sessions/revoke-all", { method: "POST" });
      pushToast({ kind: "success", title: `${res.revokedCount} outras sessões revogadas` });
      load();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Erro" });
    }
  }

  async function initMfa() {
    const res = await apiFetch<{ secret: string }>("/api/v1/pam/mfa/setup", { method: "POST" });
    setMfaSecret(res.secret);
  }

  async function confirmEnableMfa(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/pam/mfa/enable", {
        method: "POST",
        body: JSON.stringify({ code: totpCode }),
      });
      pushToast({ kind: "success", title: "MFA TOTP ativado" });
      setMfaSecret(null);
      setTotpCode("");
      window.location.reload();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Código inválido" });
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/pam/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      pushToast({ kind: "success", title: "Senha alterada e demais sessões revogadas" });
      load();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Erro ao trocar senha" });
    }
  }

  return (
    <div className="space-y-6">
      <SectionPanel
        title="Gerenciamento de Sessões"
        subtitle="Revogação imediata no servidor com invalidação de refresh tokens"
        action={<Button variant="secondary" onClick={revokeAllOthers}>Revogar Todas as Outras</Button>}
      >
        <DataTable
          loading={loading}
          rows={sessions}
          rowKey={(r) => r.id}
          columns={[
            {
              key: "id",
              header: "Sessão",
              render: (r) => (
                <div>
                  <p className="font-mono text-xs">{r.id}</p>
                  {r.isCurrent ? <Badge tone="info">Atual</Badge> : null}
                </div>
              ),
            },
            { key: "ua", header: "Agente", render: (r) => <span className="text-xs">{r.user_agent_label}</span> },
            { key: "active", header: "Última Atividade", render: (r) => <span className="font-mono text-xs">{r.last_active_at}</span> },
            {
              key: "status",
              header: "Estado",
              render: (r) =>
                r.revoked_at ? (
                  <Badge tone="danger">Revogada ({r.revoked_reason})</Badge>
                ) : (
                  <Badge tone="success">Ativa</Badge>
                ),
            },
            {
              key: "act",
              header: "Ação",
              render: (r) =>
                !r.revoked_at && !r.isCurrent ? (
                  <Button variant="danger" onClick={() => revokeOne(r.id)}>Revogar</Button>
                ) : (
                  <span className="text-xs text-[var(--muted-foreground)]">—</span>
                ),
            },
          ]}
        />
      </SectionPanel>

      <div className="grid gap-6 md:grid-cols-2">
        <SectionPanel title="Autenticação Multifator (TOTP RFC 6238)" subtitle={`Estado atual: ${actor.mfaEnabled ? "Ativo" : "Inativo"}`}>
          {!actor.mfaEnabled ? (
            <div className="space-y-3">
              <Button variant="secondary" onClick={initMfa}>Gerar Segredo TOTP</Button>
              {mfaSecret ? (
                <form onSubmit={confirmEnableMfa} className="space-y-3 rounded-md border p-3">
                  <p className="text-xs">Segredo Base32 (use em autenticador): <code className="font-mono font-bold">{mfaSecret}</code></p>
                  <Input
                    placeholder="Código de 6 dígitos"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    required
                  />
                  <Button type="submit">Confirmar Ativação MFA</Button>
                </form>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-[var(--muted-foreground)]">
              MFA ativo nesta conta. Tokens TOTP já utilizados não podem ser reutilizados no mesmo intervalo.
            </p>
          )}
        </SectionPanel>

        <SectionPanel title="Alteração de Senha">
          <form onSubmit={handleChangePassword} className="space-y-3">
            <Input
              type="password"
              placeholder="Senha atual"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <Input
              type="password"
              placeholder="Nova senha forte"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Button type="submit">Atualizar Senha</Button>
          </form>
        </SectionPanel>
      </div>
    </div>
  );
}

export default function PlayerSessionsPage() {
  return <AppShell mode="player" title="Sessões, Segurança & MFA">{(actor) => <SessionsContent actor={actor} />}</AppShell>;
}
