"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { Input, PasswordInput } from "@/components/ui/FormFields";
import { Skeleton } from "@/components/ui/Skeleton";
import { resolveSafeRedirectPath } from "@/lib/auth/safe-redirect";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { useUiStore } from "@/stores/ui-store";

export type LoginAuthState =
  | "DEFAULT"
  | "FOCUS"
  | "SUBMITTING"
  | "INVALID_INPUT"
  | "INVALID_CREDENTIALS"
  | "RATE_LIMITED"
  | "NETWORK_ERROR"
  | "SESSION_EXPIRED"
  | "SUCCESS";

interface LoginResponse {
  mfaRequired?: boolean;
  mfaChallengeToken?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const expiredFromQuery =
    searchParams.get("reason") === "session_expired" || searchParams.get("expired") === "1";
  const nextPath = resolveSafeRedirectPath(searchParams.get("next"), "/wallet");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [authState, setAuthState] = useState<LoginAuthState>(
    expiredFromQuery ? "SESSION_EXPIRED" : "DEFAULT",
  );

  function handleFieldFocus() {
    if (authState === "DEFAULT" || authState === "SESSION_EXPIRED") {
      setAuthState("FOCUS");
    }
  }

  function mapErrorState(err: unknown): { state: LoginAuthState; message: string } {
    if (err instanceof ApiClientError) {
      if (err.status === 429) {
        return {
          state: "RATE_LIMITED",
          message: "Muitas tentativas em sequência. Aguarde alguns instantes antes de tentar novamente.",
        };
      }
      if (err.status === 401 || err.status === 403 || err.status === 400) {
        return {
          state: "INVALID_CREDENTIALS",
          message: err.message || "Credenciais inválidas ou acesso bloqueado pelo PAM.",
        };
      }
      if (err.status >= 500 || err.code === "INVALID_RESPONSE") {
        return {
          state: "NETWORK_ERROR",
          message: "Serviço PAM temporariamente indisponível. Verifique a conexão local e tente novamente.",
        };
      }
      return { state: "INVALID_CREDENTIALS", message: err.message };
    }
    return {
      state: "NETWORK_ERROR",
      message: "Falha de comunicação com o servidor local de identidade.",
    };
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    if (authState === "SUBMITTING") return;

    const trimmedEmail = email.trim();
    const nextEmailErr = !trimmedEmail
      ? "Informe o e-mail sintético da conta."
      : !EMAIL_RE.test(trimmedEmail)
        ? "Formato de e-mail inválido."
        : undefined;
    const nextPassErr = password.length === 0 ? "Informe sua senha." : undefined;

    setEmailError(nextEmailErr);
    setPasswordError(nextPassErr);

    if (nextEmailErr || nextPassErr) {
      setBannerError("Revise os campos destacados antes de continuar.");
      setAuthState("INVALID_INPUT");
      return;
    }

    setBannerError(null);
    setAuthState("SUBMITTING");
    try {
      const res = await playerFetch<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: trimmedEmail, password }),
      });

      if (res.mfaRequired && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
        setAuthState("DEFAULT");
        return;
      }

      setAuthState("SUCCESS");
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      pushToast({ kind: "success", title: "Sessão experimental iniciada" });
      router.push(nextPath);
    } catch (err) {
      const mapped = mapErrorState(err);
      setBannerError(mapped.message);
      setAuthState(mapped.state);
    }
  }

  async function handleMfaSubmit(e: FormEvent) {
    e.preventDefault();
    if (!mfaChallengeToken || authState === "SUBMITTING") return;

    const code = totpCode.trim();
    if (!/^\d{6}$/.test(code)) {
      setBannerError("Informe o código TOTP de 6 dígitos.");
      setAuthState("INVALID_INPUT");
      return;
    }

    setBannerError(null);
    setAuthState("SUBMITTING");
    try {
      await playerFetch("/api/auth/mfa/verify", {
        method: "POST",
        body: JSON.stringify({ mfaChallengeToken, totpCode: code }),
      });
      setAuthState("SUCCESS");
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      pushToast({ kind: "success", title: "MFA verificado com sucesso" });
      router.push(nextPath);
    } catch (err) {
      const mapped = mapErrorState(err);
      setBannerError(mapped.message);
      setAuthState(mapped.state);
    }
  }

  const busy = authState === "SUBMITTING";

  return (
    <AuthLayout
      title={mfaChallengeToken ? "Verificação em duas etapas" : "Entrar na conta"}
      subtitle={
        mfaChallengeToken
          ? "Confirme o código de autenticação para concluir a sessão no PAM."
          : "Autenticação server-side em sessão própria com cookies HttpOnly."
      }
      footerLinks={
        <p>
          Ainda não tem conta experimental?{" "}
          <Link href="/register" className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline">
            Criar conta
          </Link>
        </p>
      }
    >
      <div data-auth-state={authState} className="space-y-4">
        {authState === "SESSION_EXPIRED" || (expiredFromQuery && authState === "FOCUS") ? (
          <AlertBanner
            kind="warning"
            title="Sessão expirada ou encerrada"
            detail="Autentique-se novamente para continuar acessando sua conta e carteiras sintéticas."
          />
        ) : null}

        {authState === "RATE_LIMITED" && bannerError ? (
          <AlertBanner kind="warning" title="Limite temporário de tentativas" detail={bannerError} />
        ) : null}

        {authState === "NETWORK_ERROR" && bannerError ? (
          <div className="space-y-2">
            <AlertBanner kind="error" title="Falha de rede com o PAM" detail={bannerError} />
            <Button
              variant="secondary"
              onClick={() => {
                setBannerError(null);
                setAuthState("DEFAULT");
              }}
              className="w-full"
            >
              Limpar aviso e tentar novamente
            </Button>
          </div>
        ) : null}

        {(authState === "INVALID_CREDENTIALS" || authState === "INVALID_INPUT") && bannerError ? (
          <AlertBanner kind="error" title="Não foi possível autenticar" detail={bannerError} />
        ) : null}

        {authState === "SUCCESS" ? (
          <AlertBanner
            kind="success"
            title="Sessão autenticada"
            detail="Redirecionando para a área autenticada..."
          />
        ) : null}

        {!mfaChallengeToken ? (
          <form onSubmit={handleLogin} noValidate className="space-y-4">
            <Input
              label="E-mail sintético"
              type="email"
              autoComplete="username"
              required
              disabled={busy}
              value={email}
              error={emailError}
              onFocus={handleFieldFocus}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError(undefined);
              }}
              placeholder="participante@exemplo.test"
            />
            <PasswordInput
              label="Senha"
              autoComplete="current-password"
              required
              disabled={busy}
              value={password}
              error={passwordError}
              onFocus={handleFieldFocus}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordError) setPasswordError(undefined);
              }}
              placeholder="••••••••••••"
            />

            <div className="flex items-center justify-between gap-3 text-sm">
              <Link href="/recover" className="inline-flex min-h-11 items-center font-semibold text-[var(--primary)] hover:underline">
                Recuperar acesso
              </Link>
              <Link href="/register" className="inline-flex min-h-11 items-center text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
                Criar conta
              </Link>
            </div>

            <Button type="submit" loading={busy} className="min-h-12 w-full">
              {busy ? "Verificando credenciais..." : "Entrar"}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleMfaSubmit} noValidate className="space-y-4">
            <Input
              label="Código TOTP (6 dígitos)"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              disabled={busy}
              value={totpCode}
              onFocus={handleFieldFocus}
              onChange={(e) => setTotpCode(e.target.value)}
              placeholder="000000"
            />
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="submit" loading={busy} className="min-h-12 flex-1">
                Confirmar MFA
              </Button>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setMfaChallengeToken(null);
                  setTotpCode("");
                  setBannerError(null);
                  setAuthState("DEFAULT");
                }}
              >
                Voltar
              </Button>
            </div>
          </form>
        )}
      </div>
    </AuthLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-md p-8"><Skeleton className="h-96 rounded-xl" /></div>}>
      <LoginContent />
    </Suspense>
  );
}
