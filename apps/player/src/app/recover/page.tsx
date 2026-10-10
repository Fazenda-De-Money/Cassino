"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { Input, PasswordInput } from "@/components/ui/FormFields";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { validatePassword } from "@/lib/validation/register-validation";

export type RecoveryStep =
  | "request"
  | "instructions"
  | "reset"
  | "confirmed"
  | "invalid_link"
  | "mfa";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface ConfirmResetResponse {
  ok?: boolean;
  message?: string;
  mfaRequired?: boolean;
  mfaChallengeToken?: string;
}

function RecoverContent() {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get("status");
  const initialToken = searchParams.get("token") ?? "";
  const initialChallenge = searchParams.get("mfa") === "required" ? "pending-challenge" : null;

  const [step, setStep] = useState<RecoveryStep>(() => {
    if (initialStatus === "invalid" || initialStatus === "expired") return "invalid_link";
    if (initialChallenge) return "mfa";
    if (initialToken) return "reset";
    return "request";
  });

  const [email, setEmail] = useState("");
  const [resetToken, setResetToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(initialChallenge);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);

  // Remove eventual token da barra de endereço imediatamente sem expor em UI ou logs.
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search.includes("token=")) {
      window.history.replaceState(null, "", "/recover");
    }
  }, []);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = setTimeout(() => setCooldownSec((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldownSec]);

  async function handleRequestSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const trimmed = email.trim();
    if (!EMAIL_RE.test(trimmed)) {
      setError("Informe um e-mail sintético válido para solicitar instruções.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await playerFetch("/api/auth/password-reset/request", {
        method: "POST",
        body: JSON.stringify({ email: trimmed }),
      });
      setCooldownSec(60);
      setStep("instructions");
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 429) {
        setError("Limite de solicitações atingido. Aguarde antes de reenviar.");
      } else {
        setError(err instanceof ApiClientError ? err.message : "Falha ao comunicar com o PAM.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleResetSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;

    if (resetToken.trim().length < 8) {
      setError("Informe o código de verificação recebido na caixa local.");
      return;
    }
    const pwError = validatePassword(newPassword);
    if (pwError) {
      setError(pwError);
      return;
    }
    if (confirmPassword !== newPassword) {
      setError("As senhas não conferem.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await playerFetch<ConfirmResetResponse>("/api/auth/password-reset/confirm", {
        method: "POST",
        body: JSON.stringify({ token: resetToken.trim(), newPassword }),
      });
      setResetToken("");
      setNewPassword("");
      setConfirmPassword("");
      if (res.mfaRequired && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
        setStep("mfa");
        return;
      }
      setStep("confirmed");
    } catch (err) {
      if (err instanceof ApiClientError && (err.status === 400 || err.status === 404 || err.status === 410)) {
        setResetToken("");
        setError(err.message);
        setStep("invalid_link");
      } else {
        setError(err instanceof ApiClientError ? err.message : "Não foi possível redefinir a senha.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleMfaVerify(e: FormEvent) {
    e.preventDefault();
    if (busy || !mfaChallengeToken) return;
    if (!/^\d{6}$/.test(totpCode.trim())) {
      setError("Informe o código TOTP de 6 dígitos.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await playerFetch("/api/auth/mfa/verify", {
        method: "POST",
        body: JSON.stringify({ mfaChallengeToken, totpCode: totpCode.trim() }),
      });
      setTotpCode("");
      setStep("confirmed");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Código MFA inválido. O acesso permanece bloqueado.",
      );
    } finally {
      setBusy(false);
    }
  }

  const TITLES: Record<RecoveryStep, { title: string; subtitle: string }> = {
    request: {
      title: "Recuperar acesso",
      subtitle: "Solicite uma instrução temporária de uso único na caixa local do PAM.",
    },
    instructions: {
      title: "Verificar instruções",
      subtitle: "Por segurança, o sistema não confirma se o e-mail está cadastrado.",
    },
    reset: {
      title: "Definir nova senha",
      subtitle: "Ao confirmar, o código é invalidado e todas as sessões anteriores são encerradas.",
    },
    confirmed: {
      title: "Senha atualizada",
      subtitle: "Credenciais redefinidas com revogação completa de sessões anteriores.",
    },
    invalid_link: {
      title: "Link inválido ou expirado",
      subtitle: "Este link não é mais válido para redefinição. Solicite uma nova instrução.",
    },
    mfa: {
      title: "Verificação MFA obrigatória",
      subtitle: "Confirme o segundo fator exigido pelo PAM. Sem fallback ou atalho.",
    },
  };

  return (
    <AuthLayout
      title={TITLES[step].title}
      subtitle={TITLES[step].subtitle}
      badgeText="Recuperação Segura · PAM"
      footerLinks={
        <p>
          Lembrou suas credenciais?{" "}
          <Link href="/login" className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline">
            Voltar ao login
          </Link>
        </p>
      }
    >
      <div data-recovery-state={step} className="space-y-4">
        {error ? <AlertBanner kind="error" title="Atenção na verificação" detail={error} /> : null}

        {step === "request" ? (
          <form onSubmit={handleRequestSubmit} noValidate className="space-y-4">
            <Input
              label="E-mail sintético cadastrado"
              type="email"
              autoComplete="email"
              required
              disabled={busy}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="participante@exemplo.test"
            />
            <Button type="submit" loading={busy} className="w-full">
              Solicitar instruções
            </Button>
          </form>
        ) : null}

        {step === "instructions" ? (
          <div className="space-y-4">
            <AlertBanner
              kind="info"
              title="Se a conta existir, a instrução foi registrada"
              detail="Confira a caixa local de teste do laboratório. Nunca compartilhe códigos de recuperação."
            />
            <div className="flex flex-col gap-2">
              <Button variant="primary" onClick={() => { setError(null); setStep("reset"); }}>
                Já possuo o código local
              </Button>
              <Button
                variant="secondary"
                disabled={cooldownSec > 0 || !EMAIL_RE.test(email.trim())}
                onClick={(e) => void handleRequestSubmit(e)}
              >
                {cooldownSec > 0 ? `Aguarde ${cooldownSec}s para reenviar` : "Solicitar novamente"}
              </Button>
            </div>
          </div>
        ) : null}

        {step === "reset" ? (
          <form onSubmit={handleResetSubmit} noValidate className="space-y-4">
            <Input
              label="Código de recuperação (mascarado)"
              type="password"
              autoComplete="one-time-code"
              required
              disabled={busy}
              value={resetToken}
              onChange={(e) => setResetToken(e.target.value)}
              hint="Nunca exibe nem registra o valor em logs."
            />
            <PasswordInput
              label="Nova senha (mínimo 6 caracteres)"
              autoComplete="new-password"
              required
              disabled={busy}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <PasswordInput
              label="Confirmar nova senha"
              autoComplete="new-password"
              required
              disabled={busy}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <Button type="submit" loading={busy} className="w-full">
              Redefinir senha
            </Button>
          </form>
        ) : null}

        {step === "mfa" ? (
          <form onSubmit={handleMfaVerify} noValidate className="space-y-4">
            <AlertBanner
              kind="warning"
              title="Desafio MFA requerido pelo PAM"
              detail="Falha no código mantém a conta protegida."
            />
            <Input
              label="Código TOTP (6 dígitos)"
              inputMode="numeric"
              maxLength={6}
              required
              disabled={busy}
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value)}
              placeholder="000000"
            />
            <Button type="submit" loading={busy} className="w-full">
              Verificar segundo fator
            </Button>
          </form>
        ) : null}

        {step === "invalid_link" ? (
          <div className="space-y-4">
            <AlertBanner
              kind="warning"
              title="Token expirado, já utilizado ou inválido"
              detail="Tokens de redefinição têm uso único e validade curta."
            />
            <div className="flex flex-col gap-2">
              <Button
                variant="primary"
                onClick={() => {
                  setError(null);
                  setResetToken("");
                  setStep("request");
                }}
              >
                Solicitar nova recuperação
              </Button>
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--muted)] px-4 text-sm font-semibold text-[var(--foreground)]"
              >
                Voltar ao login
              </Link>
            </div>
          </div>
        ) : null}

        {step === "confirmed" ? (
          <div className="space-y-4">
            <AlertBanner
              kind="success"
              title="Acesso restaurado com segurança"
              detail="Todas as sessões antigas foram revogadas no servidor."
            />
            <Link
              href="/login"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-[var(--primary)] px-4 text-sm font-bold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)]"
            >
              Entrar com a nova senha
            </Link>
          </div>
        ) : null}
      </div>
    </AuthLayout>
  );
}

export default function RecoverPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-md p-8"><Skeleton className="h-96 rounded-xl" /></div>}>
      <RecoverContent />
    </Suspense>
  );
}
