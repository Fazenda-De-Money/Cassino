"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, PasswordInput } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { humanizeAccountAction } from "@/lib/account/notifications";
import { ApiClientError, playerFetch, readCsrfToken } from "@/lib/client/api";
import { formatDateTimePtBr } from "@/lib/format/fcred";
import { validatePassword } from "@/lib/validation/register-validation";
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

interface ActivityRecord {
  id: string;
  created_at: string;
  action: string;
  outcome: string;
}

export function SecuritySection({ nextPath = "/account/security" }: { nextPath?: string }) {
  const router = useRouter();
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

  const activityQuery = useQuery({
    queryKey: ["pam", "activity"],
    queryFn: () => playerFetch<{ activity: ActivityRecord[] }>("/api/pam/activity"),
    retry: false,
  });

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [mfaSetupUri, setMfaSetupUri] = useState<string | null>(null);
  const [mfaPassword, setMfaPassword] = useState("");
  const [confirmRevokeAllOpen, setConfirmRevokeAllOpen] = useState(false);
  const [secError, setSecError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isAuthError =
    sessionsQuery.error instanceof ApiClientError &&
    (sessionsQuery.error.status === 401 || sessionsQuery.error.status === 403);
  const mfaEnabled = Boolean(meQuery.data?.actor?.mfaEnabled);
  const sessions = sessionsQuery.data?.sessions ?? [];
  const activeCount = sessions.filter((s) => !s.revoked_at).length;

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    const pwError = validatePassword(newPassword);
    if (pwError) {
      setSecError(pwError);
      return;
    }
    if (confirmNewPassword !== newPassword) {
      setSecError("A confirmação da nova senha não confere.");
      return;
    }

    setBusy(true);
    setSecError(null);
    try {
      await playerFetch("/api/pam/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      await queryClient.invalidateQueries({ queryKey: ["pam", "sessions"] });
      pushToast({ kind: "success", title: "Senha atualizada e outras sessões encerradas" });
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
      setSecError(err instanceof ApiClientError ? err.message : "Falha ao iniciar autenticação multifator.");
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
      pushToast({ kind: "success", title: "Autenticação em duas etapas ativada" });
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
      pushToast({ kind: "warning", title: "Autenticação em duas etapas desativada" });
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
      pushToast({ kind: "info", title: "Sessão encerrada" });
    } catch (err) {
      setSecError(err instanceof ApiClientError ? err.message : "Erro ao encerrar sessão.");
    }
  }

  async function revokeAllOthers() {
    setBusy(true);
    try {
      await playerFetch("/api/pam/sessions/revoke-all", { method: "POST" });
      setConfirmRevokeAllOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["pam", "sessions"] });
      pushToast({ kind: "info", title: "Demais sessões encerradas" });
    } catch (err) {
      setSecError(err instanceof ApiClientError ? err.message : "Erro ao encerrar sessões.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogoutCurrent() {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "x-csrf-token": readCsrfToken() },
      });
    } finally {
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      pushToast({ kind: "info", title: "Sessão atual encerrada" });
      router.push("/login");
    }
  }

  if (sessionsQuery.isLoading) {
    return <Skeleton className="h-56 rounded-xl" />;
  }

  if (isAuthError) {
    return (
      <EmptyState
        title="Autenticação necessária"
        description="Entre para alterar sua senha, configurar MFA e gerenciar sessões e dispositivos."
        action={
          <Link
            href={`/login?next=${encodeURIComponent(nextPath)}`}
            className="inline-flex min-h-11 items-center rounded-full bg-[var(--primary)] px-5 text-sm font-bold text-[#07190f]"
          >
            Entrar na conta
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {secError ? <AlertBanner kind="error" title="Operação não concluída" detail={secError} /> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Alteração de senha" subtitle="Por segurança, demais sessões serão encerradas ao atualizar." />
          <form onSubmit={handleChangePassword} className="space-y-4">
            <PasswordInput label="Senha atual" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            <PasswordInput label="Nova senha (mínimo 6 caracteres)" autoComplete="new-password" minLength={6} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            <PasswordInput label="Confirmar nova senha" autoComplete="new-password" minLength={6} required value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} />
            <Button type="submit" loading={busy}>Atualizar senha</Button>
          </form>
        </Card>

        <Card>
          <CardHeader
            title="Autenticação em duas etapas (MFA)"
            subtitle="Proteção adicional com aplicativo autenticador TOTP."
            action={<Badge tone={mfaEnabled ? "success" : "warning"}>{mfaEnabled ? "Ativo" : "Inativo"}</Badge>}
          />
          {!mfaEnabled ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" loading={busy} onClick={handleSetupMfa}>
                  Configurar TOTP
                </Button>
                {mfaSetupUri ? (
                  <Button variant="ghost" onClick={() => { setMfaSetupUri(null); setTotpCode(""); }}>
                    Ocultar chave
                  </Button>
                ) : null}
              </div>
              {mfaSetupUri ? (
                <form onSubmit={handleEnableMfa} className="space-y-3 border-t border-[var(--border)] pt-3">
                  <p className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-2.5 break-all font-mono text-xs text-[var(--muted-foreground)]">
                    {mfaSetupUri}
                  </p>
                  <Input label="Código de confirmação (6 dígitos)" inputMode="numeric" maxLength={6} required value={totpCode} onChange={(e) => setTotpCode(e.target.value)} />
                  <Button type="submit" loading={busy}>Ativar MFA</Button>
                </form>
              ) : null}
            </div>
          ) : (
            <form onSubmit={handleDisableMfa} className="space-y-3">
              <PasswordInput label="Senha atual" required value={mfaPassword} onChange={(e) => setMfaPassword(e.target.value)} />
              <Input label="Código TOTP atual (6 dígitos)" inputMode="numeric" maxLength={6} required value={totpCode} onChange={(e) => setTotpCode(e.target.value)} />
              <Button type="submit" variant="destructive" loading={busy}>Desativar MFA</Button>
            </form>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader
          title={`Sessões ativas e dispositivos autorizados (${activeCount})`}
          subtitle="Sessões encerradas perdem acesso imediatamente."
          action={
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setConfirmRevokeAllOpen(true)}>
                Encerrar demais sessões
              </Button>
              <Button variant="destructive" onClick={() => void handleLogoutCurrent()}>
                Sair deste dispositivo
              </Button>
            </div>
          }
        />
        <DataTable
          caption="Sessões e dispositivos"
          rows={sessions}
          rowKey={(s) => s.id}
          columns={[
            {
              key: "ua",
              header: "Dispositivo",
              render: (s) => (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{s.user_agent_label || "Navegador atual"}</span>
                  {s.isCurrent ? <Badge tone="primary">Sessão atual</Badge> : null}
                </div>
              ),
            },
            {
              key: "status",
              header: "Estado",
              render: (s) => <Badge tone={s.revoked_at ? "danger" : "success"}>{s.revoked_at ? "Encerrada" : "Ativa"}</Badge>,
            },
            {
              key: "active",
              header: "Última atividade",
              render: (s) => <span className="text-xs text-[var(--muted-foreground)]">{formatDateTimePtBr(s.last_active_at)}</span>,
            },
            {
              key: "act",
              header: "Ação",
              align: "right",
              render: (s) =>
                !s.revoked_at && !s.isCurrent ? (
                  <Button variant="secondary" onClick={() => void revokeSession(s.id)}>Encerrar</Button>
                ) : (
                  <span className="text-xs text-[var(--muted-foreground)]">{s.isCurrent ? "Atual" : "—"}</span>
                ),
            },
          ]}
        />
      </Card>

      <Card>
        <CardHeader title="Histórico recente de acesso e segurança" subtitle="Registros autenticados da sua conta." />
        <DataTable
          caption="Histórico de acesso"
          loading={activityQuery.isLoading}
          rows={(activityQuery.data?.activity ?? []).slice(0, 8)}
          rowKey={(a) => a.id}
          columns={[
            { key: "action", header: "Evento", render: (a) => <span className="font-medium">{humanizeAccountAction(a.action)}</span> },
            { key: "status", header: "Resultado", render: (a) => <Badge tone={a.outcome === "SUCCESS" ? "success" : "warning"}>{a.outcome === "SUCCESS" ? "Autorizado" : "Bloqueado"}</Badge> },
            { key: "date", header: "Data", render: (a) => <span className="text-xs text-[var(--muted-foreground)]">{formatDateTimePtBr(a.created_at)}</span> },
          ]}
        />
      </Card>

      <Modal
        open={confirmRevokeAllOpen}
        title="Encerrar todas as demais sessões?"
        description="Somente este dispositivo continuará conectado."
        onClose={() => setConfirmRevokeAllOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmRevokeAllOpen(false)}>Cancelar</Button>
            <Button variant="destructive" loading={busy} onClick={() => void revokeAllOthers()}>Confirmar encerramento</Button>
          </>
        }
      >
        <p className="text-sm text-[var(--muted-foreground)]">
          Outros navegadores ou dispositivos precisarão entrar novamente e informar o código MFA, caso ativo.
        </p>
      </Modal>
    </div>
  );
}
