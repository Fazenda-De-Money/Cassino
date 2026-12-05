"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, LockKeyhole, Moon, ShieldCheck, Sun } from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { AlertBanner, Button, Input } from "@/components/ui/primitives";
import { resolveSafeAdminRedirect } from "@/lib/auth/safe-admin-redirect";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import type { Role } from "@/lib/types";

function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { theme, toggleTheme } = useTheme();
  const { pushToast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reason = searchParams.get("reason");
  const safeNext = resolveSafeAdminRedirect(searchParams.get("next"));

  const reasonBanner =
    reason === "session_expired"
      ? "Sua sessão administrativa expirou ou foi revogada. Autentique-se novamente com MFA."
      : reason === "mfa_required"
        ? "Verificação em duas etapas obrigatória para acessar o painel administrativo."
        : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mfaChallengeToken) {
        const res = await apiFetch<{ user: { role: Role } }>("/api/v1/auth/mfa/verify", {
          method: "POST",
          body: JSON.stringify({ mfaChallengeToken, totpCode }),
        });
        if (res.user.role === "PLAYER") {
          setError("Conta de jogador não possui acesso ao console administrativo.");
          return;
        }
        pushToast({ kind: "success", title: "Sessão administrativa autenticada" });
        router.replace(safeNext);
        return;
      }

      const res = await apiFetch<{
        mfaRequired: boolean;
        mfaChallengeToken?: string;
        user?: { role: Role };
      }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      if (res.mfaRequired && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
        pushToast({ kind: "info", title: "Informe o código TOTP do autenticador" });
        return;
      }

      setError("Desafio MFA obrigatório ausente na resposta do servidor.");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Falha na autenticação administrativa.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-10 sm:px-6">
      <header className="mb-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md border bg-[var(--card)] text-[var(--primary)]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="font-mono text-xs font-semibold tracking-wider text-[var(--muted-foreground)]">
              CORE_ZERO · ADMINISTRAÇÃO
            </p>
            <h1 className="text-xl font-semibold tracking-tight">Console Operacional</h1>
          </div>
        </div>
        <Button variant="secondary" onClick={toggleTheme}>
          {theme === "dark" ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          <span>{theme === "dark" ? "Tema Claro" : "Tema Escuro"}</span>
        </Button>
      </header>

      <section className="rounded-lg border bg-[var(--card)] p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2 border-b pb-3">
          <LockKeyhole className="h-4 w-4 text-[var(--info)]" aria-hidden="true" />
          <h2 className="text-base font-semibold">
            {mfaChallengeToken ? "Verificação MFA Obrigatória (TOTP)" : "Acesso Administrativo Restrito"}
          </h2>
        </div>

        <p className="text-sm text-[var(--muted-foreground)]">
          {mfaChallengeToken
            ? "Digite o código de 6 dígitos do seu autenticador para liberar a sessão administrativa."
            : "Autenticação exclusiva para operadores autorizados em origem administrativa isolada."}
        </p>

        {reasonBanner && !error ? (
          <div className="mt-4">
            <AlertBanner kind="info" title="Autenticação necessária" detail={reasonBanner} />
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error ? <AlertBanner kind="error" title="Acesso recusado" detail={error} /> : null}

          {!mfaChallengeToken ? (
            <>
              <div>
                <label htmlFor="admin-email" className="mb-1 block text-xs font-medium">
                  E-mail administrativo
                </label>
                <Input
                  id="admin-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operador@lab.igaming.test"
                />
              </div>

              <div>
                <label htmlFor="admin-password" className="mb-1 block text-xs font-medium">
                  Senha
                </label>
                <div className="relative flex items-center">
                  <Input
                    id="admin-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                    className="absolute right-1 inline-flex h-9 w-9 items-center justify-center rounded text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div>
              <label htmlFor="admin-totp" className="mb-1 block text-xs font-medium">
                Código TOTP (6 dígitos)
              </label>
              <Input
                id="admin-totp"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                autoComplete="one-time-code"
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                className="font-mono tracking-widest"
              />
            </div>
          )}

          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Autenticando..." : mfaChallengeToken ? "Validar Código MFA" : "Entrar na Administração"}
          </Button>

          {mfaChallengeToken ? (
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() => {
                setMfaChallengeToken(null);
                setTotpCode("");
                setError(null);
              }}
            >
              Voltar às credenciais
            </Button>
          ) : null}
        </form>

        <div className="mt-5 flex items-center justify-between border-t pt-4 text-xs text-[var(--muted-foreground)]">
          <span>Sem autocadastro público</span>
          <Link href="/recover" className="font-medium text-[var(--foreground)] underline">
            Recuperação controlada de senha
          </Link>
        </div>
      </section>

      <footer className="mt-4 text-center text-xs text-[var(--muted-foreground)]">
        Ambiente experimental local · Dados sintéticos · Sessão host-only com MFA obrigatório
      </footer>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="mx-auto flex min-h-screen max-w-lg items-center justify-center p-6 text-sm">Carregando console administrativo...</main>}>
      <AdminLoginForm />
    </Suspense>
  );
}
