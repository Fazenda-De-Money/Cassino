"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/FormFields";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { useUiStore } from "@/stores/ui-store";

interface LoginResponse {
  mfaRequired?: boolean;
  mfaChallengeToken?: string;
}

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [showRecovery, setShowRecovery] = useState(false);
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [recoveryInfo, setRecoveryInfo] = useState<string | null>(null);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await playerFetch<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (res.mfaRequired && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      pushToast({ kind: "success", title: "Sessão experimental iniciada" });
      router.push("/wallet");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Não foi possível autenticar.");
    } finally {
      setLoading(false);
    }
  }

  async function handleMfaSubmit(e: FormEvent) {
    e.preventDefault();
    if (!mfaChallengeToken) return;
    setLoading(true);
    setError(null);
    try {
      await playerFetch("/api/auth/mfa/verify", {
        method: "POST",
        body: JSON.stringify({ mfaChallengeToken, totpCode: totpCode.trim() }),
      });
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      pushToast({ kind: "success", title: "MFA verificado com sucesso" });
      router.push("/wallet");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Código MFA inválido.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResetRequest(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setRecoveryInfo(null);
    try {
      const res = await playerFetch<{ message?: string }>("/api/auth/password-reset/request", {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      });
      setRecoveryInfo(res.message ?? "Solicitação registrada.");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Falha na solicitação.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResetConfirm(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await playerFetch<{ message?: string }>("/api/auth/password-reset/confirm", {
        method: "POST",
        body: JSON.stringify({ token: resetToken.trim(), newPassword }),
      });
      setRecoveryInfo(res.message ?? "Senha redefinida.");
      setShowRecovery(false);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Token de redefinição inválido.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <PlayerShell
      title="Entrar na Conta Experimental"
      subtitle="Autenticação server-side delegada ao PAM (127.0.0.1:3000) via cookies HttpOnly."
    >
      <div className="mx-auto max-w-lg space-y-6">
        <AlertBanner
          kind="info"
          title="Fonte única de identidade (PAM)"
          detail="Contas suspensas, autoexcluídas, encerradas ou com sessão revogada são bloqueadas pelo backend PAM."
        />

        {error ? <AlertBanner kind="error" title="Falha de autenticação" detail={error} /> : null}
        {recoveryInfo ? <AlertBanner kind="success" title="Recuperação de senha" detail={recoveryInfo} /> : null}

        {!mfaChallengeToken ? (
          <Card>
            <CardHeader title="Credenciais sintéticas" subtitle="Utilize sua conta experimental cadastrada no PAM." />
            <form onSubmit={handleLogin} className="space-y-4">
              <Input
                label="E-mail sintético"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="participante@corezero.local"
              />
              <Input
                label="Senha"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <Button type="submit" loading={loading}>
                  Entrar
                </Button>
                <Button variant="ghost" onClick={() => setShowRecovery((v) => !v)}>
                  {showRecovery ? "Ocultar recuperação" : "Recuperar senha"}
                </Button>
              </div>
            </form>
          </Card>
        ) : (
          <Card>
            <CardHeader title="Verificação MFA (TOTP)" subtitle="Informe o código de 6 dígitos do autenticador." />
            <form onSubmit={handleMfaSubmit} className="space-y-4">
              <Input
                label="Código TOTP (6 dígitos)"
                inputMode="numeric"
                maxLength={6}
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
              />
              <div className="flex gap-3">
                <Button type="submit" loading={loading}>
                  Validar MFA
                </Button>
                <Button variant="secondary" onClick={() => setMfaChallengeToken(null)}>
                  Voltar
                </Button>
              </div>
            </form>
          </Card>
        )}

        {showRecovery ? (
          <Card>
            <CardHeader title="Recuperação segura de senha" subtitle="Fluxo local auditável sem envio externo." />
            <form onSubmit={handleResetRequest} className="space-y-3">
              <Input
                label="E-mail cadastrado para gerar token"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Button type="submit" variant="secondary" loading={loading}>
                Solicitar token de redefinição
              </Button>
            </form>
            <form onSubmit={handleResetConfirm} className="mt-5 space-y-3 border-t border-[var(--border)] pt-4">
              <Input
                label="Token recebido no outbox simulado"
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
              />
              <Input
                label="Nova senha (mínimo 10 caracteres)"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <Button type="submit" loading={loading}>
                Confirmar nova senha
              </Button>
            </form>
          </Card>
        ) : null}

        <p className="text-sm text-[var(--muted-foreground)]">
          Ainda não possui conta experimental?{" "}
          <Link href="/register" className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline">
            Criar cadastro sintético
          </Link>
        </p>
      </div>
    </PlayerShell>
  );
}
