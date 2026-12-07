"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, KeyRound, Lock, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { Input, PasswordInput } from "@/components/ui/FormFields";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { useUiStore } from "@/stores/ui-store";
import { CoreZeroEmblem } from "./CoreZeroEmblem";
import { PlayerRegisterForm } from "./PlayerRegisterForm";
import type { AuthPanelTab, AuthProposalId, SceneSignal } from "./types";

interface PlayerAuthEngineProps {
  variant: AuthProposalId;
  initialMode?: AuthPanelTab;
  initialReason?: string | null;
  staticFallback: boolean;
  onSceneSignal?: (signal: SceneSignal) => void;
  title: string;
  subtitle: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PANEL_CLASSES: Record<AuthProposalId, string> = {
  "emerald-entrance": "auth18-panel-deco",
  guardians: "auth18-panel-sanctuary",
  "emerald-motion": "auth18-panel-editorial",
};

export function PlayerAuthEngine({
  variant,
  initialMode = "login",
  initialReason = null,
  staticFallback,
  onSceneSignal,
  title,
  subtitle,
}: PlayerAuthEngineProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const [tab, setTab] = useState<AuthPanelTab>(initialMode);
  const [simulatedExpired, setSimulatedExpired] = useState(initialReason === "session_expired");
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginEmailErr, setLoginEmailErr] = useState<string | undefined>(undefined);
  const [loginPassErr, setLoginPassErr] = useState<string | undefined>(undefined);
  const [recoverEmail, setRecoverEmail] = useState("");
  const [recoverTokenInfo, setRecoverTokenInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [confirmedEmail, setConfirmedEmail] = useState<string | null>(null);

  const emitSignal = (s: SceneSignal) => onSceneSignal?.(s);

  useEffect(() => {
    if (simulatedExpired && !bannerError && !mfaChallengeToken) {
      emitSignal("session-expired");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simulatedExpired]);

  function switchTab(nextTab: AuthPanelTab) {
    setTab(nextTab);
    setBannerError(null);
    setMfaChallengeToken(null);
    setRecoverTokenInfo(null);
    setConfirmedEmail(null);
    emitSignal(nextTab === "recover" ? "recover" : simulatedExpired ? "session-expired" : "idle");
  }

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBannerError(null);

    if (mfaChallengeToken) {
      if (!/^\d{6}$/.test(totpCode.trim())) {
        setBannerError("Informe o código TOTP de 6 dígitos.");
        emitSignal("error");
        return;
      }
      setBusy(true);
      emitSignal("loading");
      try {
        await playerFetch("/api/auth/mfa/verify", {
          method: "POST",
          body: JSON.stringify({ mfaChallengeToken, totpCode: totpCode.trim() }),
        });
        await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
        emitSignal("confirmed");
        pushToast({ kind: "success", title: "Sessão Player autenticada com MFA" });
        router.replace("/wallet");
      } catch (err) {
        emitSignal("error");
        setBannerError(err instanceof ApiClientError ? err.message : "Código MFA inválido.");
      } finally {
        setBusy(false);
      }
      return;
    }

    const emailErr = !EMAIL_RE.test(loginEmail.trim()) ? "Informe um e-mail válido." : undefined;
    const passErr = loginPassword.length < 1 ? "Informe a senha da conta." : undefined;
    setLoginEmailErr(emailErr);
    setLoginPassErr(passErr);
    if (emailErr || passErr) {
      emitSignal("error");
      setBannerError("Revise os campos antes de entrar.");
      return;
    }

    setBusy(true);
    emitSignal("loading");
    try {
      const res = await playerFetch<{ mfaRequired?: boolean; mfaChallengeToken?: string }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });
      if (res.mfaRequired && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
        emitSignal("mfa");
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      emitSignal("confirmed");
      pushToast({ kind: "success", title: "Sessão Player autenticada" });
      router.replace("/wallet");
    } catch (err) {
      emitSignal("error");
      setBannerError(err instanceof ApiClientError ? err.message : "Credenciais inválidas ou PAM indisponível.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRecoverSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!EMAIL_RE.test(recoverEmail.trim())) {
      emitSignal("error");
      setBannerError("Informe um e-mail válido para recuperação.");
      return;
    }
    setBusy(true);
    setBannerError(null);
    emitSignal("loading");
    try {
      const res = await playerFetch<{ message?: string }>("/api/auth/password-reset/request", {
        method: "POST",
        body: JSON.stringify({ email: recoverEmail.trim() }),
      });
      emitSignal("confirmed");
      setRecoverTokenInfo(
        res.message ?? "Se a conta existir no ambiente privado, a solicitação foi registrada na caixa local.",
      );
    } catch (err) {
      emitSignal("error");
      setBannerError(err instanceof ApiClientError ? err.message : "Não foi possível processar a recuperação.");
    } finally {
      setBusy(false);
    }
  }

  const transition = staticFallback ? { duration: 0 } : { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] as const };

  return (
    <section
      aria-label="Painel de autenticação CORE_ZERO"
      className={`${PANEL_CLASSES[variant]} w-full rounded-2xl p-5 sm:p-7`}
    >
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <CoreZeroEmblem signal={busy ? "loading" : bannerError ? "error" : "idle"} staticFallback={staticFallback} />
          <div>
            <p className="text-xs font-semibold text-[var(--accent-gold)]">CORE_ZERO · Acesso Privado FCRED</p>
            <h1 className="auth18-display-heading mt-0.5 text-2xl font-bold tracking-tight text-[var(--foreground)]">
              {title}
            </h1>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSimulatedExpired((v) => !v)}
          className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--muted-foreground)] transition-colors duration-150 hover:border-[var(--accent-gold)] hover:text-[var(--foreground)]"
        >
          {simulatedExpired ? "Ocultar expirada" : "Simular expirada"}
        </button>
      </div>

      <p className="mb-5 max-w-[60ch] text-sm leading-relaxed text-[var(--muted-foreground)]">{subtitle}</p>

      {!mfaChallengeToken && !confirmedEmail ? (
        <div role="tablist" aria-label="Modo de autenticação" className="mb-5 grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-1">
          {(
            [
              { id: "login", label: "Entrar" },
              { id: "register", label: "Criar conta" },
              { id: "recover", label: "Recuperar" },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchTab(item.id)}
                className="relative min-h-11 rounded-lg px-2 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150"
              >
                {active ? (
                  <motion.span
                    layoutId={`auth18-tab-pill-${variant}`}
                    transition={transition}
                    className="absolute inset-0 rounded-lg bg-[var(--primary)]"
                  />
                ) : null}
                <span className={`relative z-10 ${active ? "text-[var(--primary-foreground)]" : "text-[var(--muted-foreground)]"}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {simulatedExpired && !bannerError ? (
        <div className="mb-4">
          <AlertBanner
            kind="warning"
            title="Sessão encerrada"
            detail="Sua sessão anterior expirou ou foi revogada. Autentique-se novamente para continuar."
          />
        </div>
      ) : null}

      {bannerError ? (
        <motion.div
          className="mb-4"
          animate={staticFallback ? undefined : { x: [0, -5, 5, -3, 0] }}
          transition={{ duration: 0.22 }}
        >
          <AlertBanner kind="error" title="Revisar autenticação" detail={bannerError} />
        </motion.div>
      ) : null}

      <AnimatePresence mode="wait" initial={false}>
        {confirmedEmail ? (
          <motion.div key="confirmed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transition} className="space-y-4">
            <AlertBanner kind="success" title="Conta pronta no PAM" detail={`Cadastro de ${confirmedEmail} concluído com papel Player.`} />
            <Link
              href="/wallet"
              className="inline-flex min-h-12 w-full items-center justify-center rounded-md bg-[var(--primary)] px-4 text-sm font-bold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)]"
            >
              Acessar Carteira FCRED
            </Link>
          </motion.div>
        ) : mfaChallengeToken ? (
          <motion.form key="mfa" onSubmit={handleLoginSubmit} noValidate initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transition} className="space-y-4">
            <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--foreground)]">
              <ShieldCheck aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" />
              <span>Desafio MFA obrigatório (TOTP 6 dígitos)</span>
            </div>
            <Input
              label="Código TOTP"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={totpCode}
              onFocus={() => emitSignal("mfa")}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
            />
            <div className="flex gap-2">
              <Button type="button" variant="secondary" className="min-h-12" onClick={() => switchTab("login")}>
                <ArrowLeft aria-hidden="true" className="mr-1.5 h-4 w-4" /> Voltar
              </Button>
              <Button type="submit" loading={busy} className="min-h-12 flex-1">
                Confirmar MFA
              </Button>
            </div>
          </motion.form>
        ) : tab === "login" ? (
          <motion.form key="login" onSubmit={handleLoginSubmit} noValidate initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transition} className="space-y-4">
            <Input
              label="E-mail"
              type="email"
              autoComplete="email"
              required
              value={loginEmail}
              error={loginEmailErr}
              onFocus={() => emitSignal("focus-identity")}
              onBlur={() => emitSignal("idle")}
              onChange={(e) => {
                setLoginEmail(e.target.value);
                if (loginEmailErr && EMAIL_RE.test(e.target.value.trim())) setLoginEmailErr(undefined);
              }}
              placeholder="participante@exemplo.test"
            />
            <PasswordInput
              label="Senha"
              autoComplete="current-password"
              required
              value={loginPassword}
              error={loginPassErr}
              onVisibilityChange={(vis) => emitSignal(vis ? "password-visible" : "focus-password")}
              onFocus={() => emitSignal("focus-password")}
              onBlur={() => emitSignal("idle")}
              onChange={(e) => {
                setLoginPassword(e.target.value);
                if (loginPassErr && e.target.value.length > 0) setLoginPassErr(undefined);
              }}
            />
            <Button type="submit" loading={busy} className="min-h-12 w-full">
              <Lock aria-hidden="true" className="mr-2 h-4 w-4" /> Entrar no ambiente privado
            </Button>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[var(--muted-foreground)]">
              <span>Sessão isolada · Cookies host-only</span>
              <Link href="/recover" className="inline-flex min-h-11 items-center font-semibold text-[var(--primary)] hover:underline">
                Tela completa de recuperação
              </Link>
            </div>
          </motion.form>
        ) : tab === "register" ? (
          <motion.div key="register" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transition}>
            <PlayerRegisterForm
              busy={busy}
              setBusy={setBusy}
              setBannerError={setBannerError}
              emitSignal={emitSignal}
              onRegistered={setConfirmedEmail}
            />
          </motion.div>
        ) : (
          <motion.form key="recover" onSubmit={handleRecoverSubmit} noValidate initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transition} className="space-y-4">
            {recoverTokenInfo ? <AlertBanner kind="success" title="Solicitação registrada" detail={recoverTokenInfo} /> : null}
            <Input
              label="E-mail da conta"
              type="email"
              autoComplete="email"
              required
              value={recoverEmail}
              onFocus={() => emitSignal("recover")}
              onChange={(e) => setRecoverEmail(e.target.value)}
              placeholder="nome@exemplo.test"
            />
            <Button type="submit" loading={busy} className="min-h-12 w-full">
              <KeyRound aria-hidden="true" className="mr-2 h-4 w-4" /> Solicitar recuperação local
            </Button>
          </motion.form>
        )}
      </AnimatePresence>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted-foreground)]">
        <Link href="/auth-preview" className="inline-flex min-h-11 items-center font-semibold text-[var(--foreground)] hover:text-[var(--primary)]">
          Comparar 3 propostas
        </Link>
        <Link href="/login" className="inline-flex min-h-11 items-center hover:text-[var(--foreground)]">
          Login atual (/login)
        </Link>
      </div>
    </section>
  );
}
