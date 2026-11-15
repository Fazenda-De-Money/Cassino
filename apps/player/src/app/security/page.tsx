"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/FormFields";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { formatDateTimePtBr } from "@/lib/format/fcred";
import { useUiStore } from "@/stores/ui-store";

interface SessionRow {
  id: string;
  user_agent_label: string;
  created_at: string;
  last_active_at: string;
  expires_at: string;
  revoked_at: string | null;
  revoked_reason: string | null;
  isCurrent: boolean;
}

export default function SecurityPage() {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const sessionsQuery = useQuery({
    queryKey: ["pam", "sessions"],
    queryFn: () => playerFetch<{ sessions: SessionRow[] }>("/api/pam/sessions"),
    retry: false,
  });

  const meQuery = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => playerFetch<{ actor: { mfaEnabled?: boolean } }>("/api/auth/me"),
    retry: false,
  });

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [mfaSetupUri, setMfaSetupUri] = useState<string | null>(null);
  const [mfaPassword, setMfaPassword] = useState("");
  const [secError, setSecError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isAuthError = sessionsQuery.error instanceof ApiClientError && (sessionsQuery.error.status === 401 || sessionsQuery.error.status === 403);
  const mfaEnabled = Boolean(meQuery.data?.actor?.mfaEnabled);

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setSecError(null);
    try {
      await playerFetch("/api/pam/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      await queryClient.invalidateQueries({ queryKey: ["pam", "sessions"] });
      pushToast({ kind: "success", title: "Senha atualizada e outras sessões revogadas" });
    } catch (err) {
      setSecError(err instanceof ApiClientError ? err.message : "Erro ao alterar senha.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSetupMfa() {
    setBusy(true);
    setSecError(null);
    try {
      const res = await playerFetch<{ otpauthUri: string }>("/api/pam/mfa/setup", { method: "POST" });
      setMfaSetupUri(res.otpauthUri);
    } catch (err) {
      setSecError(err instanceof ApiClientError ? err.message : "Falha ao iniciar MFA.");
    } finally {
      setBusy(false);
    }
  }

  async function handleEnableMfa(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setSecError(null);
    try {
      await playerFetch("/api/pam/mfa/enable", {
        method: "POST",
        body: JSON.stringify({ code: totpCode.trim() }),
      });
      setMfaSetupUri(null);
      setTotpCode("");
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      pushToast({ kind: "success", title: "MFA TOTP habilitado" });
    } catch (err) {
      setSecError(err instanceof ApiClientError ? err.message : "Código TOTP inválido.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDisableMfa(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setSecError(null);
    try {
      await playerFetch("/api/pam/mfa/disable", {
        method: "POST",
        body: JSON.stringify({ currentPassword: mfaPassword, code: totpCode.trim() }),
      });
      setMfaPassword("");
      setTotpCode("");
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      pushToast({ kind: "warning", title: "MFA TOTP desativado" });
    } catch (err) {
      setSecError(err instanceof ApiClientError ? err.message : "Falha ao desativar MFA.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeSession(id: string) {
    try {
      await playerFetch(`/api/pam/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
      await queryClient.invalidateQueries({ queryKey: ["pam", "sessions"] });
      pushToast({ kind: "info", title: "Sessão revogada" });
    } catch (err) {
      setSecError(err instanceof ApiClientError ? err.message : "Erro ao revogar sessão.");
    }
  }

  async function revokeAllOthers() {
    try {
      await playerFetch("/api/pam/sessions/revoke-all", { method: "POST" });
      await queryClient.invalidateQueries({ queryKey: ["pam", "sessions"] });
      pushToast({ kind: "info", title: "Demais sessões revogadas" });
    } catch (err) {
      setSecError(err instanceof ApiClientError ? err.message : "Erro ao revogar sessões.");
    }
  }

  return (
    <PlayerShell title="Sessões, Senha e MFA" subtitle="Gerenciamento de credenciais, autenticação TOTP e revogação de sessões no PAM.">
      <div className="space-y-6">
        {secError ? <AlertBanner kind="error" title="Operação de segurança falhou" detail={secError} /> : null}

        {sessionsQuery.isLoading ? (
          <Skeleton className="h-48" />
        ) : isAuthError ? (
          <EmptyState
            title="Autenticação necessária"
            description={(sessionsQuery.error as ApiClientError).message}
            action={
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)]"
              >
                Entrar no PAM
              </Link>
            }
          />
        ) : (
          <>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader title="Alterar Senha" subtitle="Outras sessões são revogadas automaticamente." />
                <form onSubmit={handleChangePassword} className="space-y-4">
                  <Input label="Senha atual" type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
                  <Input label="Nova senha (mínimo 10 caracteres)" type="password" minLength={10} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                  <Button type="submit" loading={busy}>Atualizar senha</Button>
                </form>
              </Card>

              <Card>
                <CardHeader
                  title="Autenticação Multifator (TOTP)"
                  action={<Badge tone={mfaEnabled ? "success" : "warning"}>{mfaEnabled ? "MFA ATIVO" : "MFA INATIVO"}</Badge>}
                />
                {!mfaEnabled ? (
                  <div className="space-y-4">
                    <Button variant="secondary" loading={busy} onClick={handleSetupMfa}>
                      Gerar configuração TOTP
                    </Button>
                    {mfaSetupUri ? (
                      <form onSubmit={handleEnableMfa} className="space-y-3 border-t border-[var(--border)] pt-3">
                        <p className="break-all font-mono text-xs text-[var(--muted-foreground)]">URI: {mfaSetupUri}</p>
                        <Input label="Código TOTP de confirmação" maxLength={6} required value={totpCode} onChange={(e) => setTotpCode(e.target.value)} />
                        <Button type="submit" loading={busy}>Ativar MFA</Button>
                      </form>
                    ) : null}
                  </div>
                ) : (
                  <form onSubmit={handleDisableMfa} className="space-y-3">
                    <Input label="Senha atual" type="password" required value={mfaPassword} onChange={(e) => setMfaPassword(e.target.value)} />
                    <Input label="Código TOTP atual" maxLength={6} required value={totpCode} onChange={(e) => setTotpCode(e.target.value)} />
                    <Button type="submit" variant="destructive" loading={busy}>Desativar MFA</Button>
                  </form>
                )}
              </Card>
            </div>

            <Card>
              <CardHeader
                title="Sessões Registradas no PAM"
                action={
                  <Button variant="secondary" onClick={() => void revokeAllOthers()}>
                    Revogar demais sessões
                  </Button>
                }
              />
              <DataTable
                caption="Sessões do participante"
                rows={sessionsQuery.data?.sessions ?? []}
                rowKey={(s) => s.id}
                columns={[
                  {
                    key: "ua",
                    header: "Dispositivo",
                    render: (s) => (
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{s.user_agent_label || "Sessão"}</span>
                        {s.isCurrent ? <Badge tone="primary">Atual</Badge> : null}
                      </div>
                    ),
                  },
                  {
                    key: "status",
                    header: "Estado",
                    render: (s) => (
                      <Badge tone={s.revoked_at ? "danger" : "success"}>{s.revoked_at ? s.revoked_reason ?? "REVOKED" : "ATIVA"}</Badge>
                    ),
                  },
                  { key: "active", header: "Última atividade", render: (s) => <span className="text-xs text-[var(--muted-foreground)]">{formatDateTimePtBr(s.last_active_at)}</span> },
                  {
                    key: "act",
                    header: "Ação",
                    align: "right",
                    render: (s) =>
                      !s.revoked_at && !s.isCurrent ? (
                        <Button variant="secondary" onClick={() => void revokeSession(s.id)}>
                          Revogar
                        </Button>
                      ) : (
                        <span className="text-xs text-[var(--muted-foreground)]">—</span>
                      ),
                  },
                ]}
              />
            </Card>
          </>
        )}
      </div>
    </PlayerShell>
  );
}
