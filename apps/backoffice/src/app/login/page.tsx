"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { AlertBanner, Button, Input } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import type { Role } from "@/lib/types";

const LAB_ACCOUNTS = [
  { email: "player.alpha@lab.igaming.test", role: "PLAYER" },
  { email: "admin.one@lab.igaming.test", role: "ADMIN (Maker)" },
  { email: "admin.two@lab.igaming.test", role: "ADMIN (Checker)" },
  { email: "security@lab.igaming.test", role: "SECURITY_ANALYST" },
  { email: "compliance@lab.igaming.test", role: "COMPLIANCE" },
  { email: "finance@lab.igaming.test", role: "FINANCIAL_ANALYST" },
  { email: "support@lab.igaming.test", role: "SUPPORT" },
  { email: "superadmin@lab.igaming.test", role: "SUPER_ADMIN" },
];

export default function LoginPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { pushToast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
        pushToast({ kind: "success", title: "Autenticação MFA concluída" });
        router.replace(res.user.role === "PLAYER" ? "/player" : "/backoffice");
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

      if (res.user) {
        pushToast({ kind: "success", title: "Sessão iniciada" });
        router.replace(res.user.role === "PLAYER" ? "/player" : "/backoffice");
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Falha na autenticação.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="font-mono text-sm font-bold">IGAMING_CORE · LABORATÓRIO SINTÉTICO</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Acesso ao PAM & Back-Office</h1>
        </div>
        <Button variant="secondary" onClick={toggleTheme} aria-label="Alternar tema">
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          <span>{theme === "dark" ? "Claro" : "Escuro"}</span>
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-lg border bg-[var(--card)] p-6">
          <h2 className="text-base font-semibold">
            {mfaChallengeToken ? "Verificação em Duas Etapas (TOTP)" : "Entrar com Credencial Sintética"}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Sessões em cookies HttpOnly com rotação de refresh token e proteção CSRF.
          </p>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {error ? <AlertBanner kind="error" title="Autenticação recusada" detail={error} /> : null}

            {!mfaChallengeToken ? (
              <>
                <div>
                  <label htmlFor="login-email" className="mb-1 block text-xs font-medium">
                    E-mail sintético
                  </label>
                  <Input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="usuario@lab.igaming.test"
                  />
                </div>
                <div>
                  <label htmlFor="login-password" className="mb-1 block text-xs font-medium">
                    Senha
                  </label>
                  <Input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                  />
                </div>
              </>
            ) : (
              <div>
                <label htmlFor="login-totp" className="mb-1 block text-xs font-medium">
                  Código TOTP (6 dígitos)
                </label>
                <Input
                  id="login-totp"
                  inputMode="numeric"
                  pattern="\d{6}"
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="000000"
                />
              </div>
            )}

            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Autenticando..." : mfaChallengeToken ? "Validar Código MFA" : "Entrar"}
            </Button>
          </form>

          <div className="mt-4 flex flex-wrap justify-between gap-2 border-t pt-4 text-sm">
            <Link href="/register" className="underline">
              Criar conta experimental
            </Link>
            <Link href="/recover" className="underline">
              Recuperar senha
            </Link>
          </div>
        </section>

        <section className="rounded-lg border bg-[var(--card)] p-6">
          <h2 className="text-base font-semibold">Contas Sintéticas de Laboratório</h2>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Clique para preencher o e-mail sintético e informe a senha definida localmente em{" "}
            <code className="rounded bg-[var(--muted)] px-1.5 py-0.5 text-xs">IGC_LAB_DEFAULT_PASSWORD</code>.
          </p>
          <div className="mt-4 grid gap-2">
            {LAB_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword("");
                  setMfaChallengeToken(null);
                }}
                className="flex min-h-11 items-center justify-between rounded-md border px-3 py-2 text-left text-xs hover:bg-[var(--muted)]"
              >
                <span className="font-mono">{acc.email}</span>
                <span className="rounded bg-[var(--muted)] px-2 py-0.5 font-medium">{acc.role}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
