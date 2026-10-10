"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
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
  centeredLogo?: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PANEL_CLASSES: Record<AuthProposalId, string> = {
  "emerald-entrance": "auth18-panel-deco",
  guardians: "auth18-panel-sanctuary",
  "emerald-motion": "auth18-panel-editorial",
};

const TAB_COPY: Record<AuthPanelTab, { heading: string; sub: string }> = {
  login: { heading: "Entrar na sua conta", sub: "Acesse a Esmeralda Bet" },
  register: { heading: "Criar sua conta", sub: "É rápido, seguro e simples" },
  recover: { heading: "Recuperar acesso", sub: "Solicitação controlada no PAM" },
};

export function PlayerAuthEngine({
  variant,
  initialMode = "login",
  initialReason = null,
  staticFallback,
  onSceneSignal,
  centeredLogo = true,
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

  const slideMotion = staticFallback
    ? { initial: false, animate: { opacity: 1, x: 0 }, exit: { opacity: 1, x: 0 }, transition: { duration: 0 } }
    : {
        initial: { opacity: 0, x: 16 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -16 },
        transition: { duration: 0.22, ease: [0.2, 0.8, 0.2, 1] as const },
      };

  const activeCopy = TAB_COPY[tab];
  const activeSignal: SceneSignal = busy ? "loading" : bannerError ? "error" : "idle";

  return (
    <div className="w-full space-y-3">
      <section
        aria-label="Painel de autenticação Esmeralda Bet"
        className={`${PANEL_CLASSES[variant]} w-full rounded-2xl p-5 text-[#f5f7f4] sm:p-7`}
      >
        <div className={`mb-4 ${centeredLogo ? "flex flex-col items-center text-center" : "flex flex-col items-start text-left"}`}>
          <CoreZeroEmblem signal={activeSignal} staticFallback={staticFallback} layout={centeredLogo ? "stacked" : "compact"} />
          <h1 className="auth18-display-heading mt-3 text-2xl font-bold tracking-tight text-[#f5f7f4]">
            {mfaChallengeToken ? "Verificação em duas etapas" : confirmedEmail ? "Conta criada com sucesso" : activeCopy.heading}
          </h1>
          <p className="mt-1 text-sm text-[#b4bcd0]">
            {mfaChallengeToken ? "Confirme o código TOTP de 6 dígitos" : activeCopy.sub}
          </p>
        </div>

        {!mfaChallengeToken && !confirmedEmail ? (
          <div role="tablist" aria-label="Alternar acesso" className="mb-5 grid grid-cols-3 gap-1 rounded-xl border border-[#20382f] bg-[#08100d] p-1">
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
                  className="relative min-h-11 rounded-lg px-2 text-xs font-semibold sm:text-sm"
                >
                  {active ? (
                    <motion.span
                      layoutId={`auth18-tab-pill-${variant}`}
                      transition={staticFallback ? { duration: 0 } : { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
                      className="absolute inset-0 rounded-lg bg-[#10c27a]"
                    />
                  ) : null}
                  <span className={`relative z-10 ${active ? "font-bold text-[#041a10]" : "text-[#b4bcd0]"}`}>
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
              detail="Sua sessão anterior expirou ou foi revogada. Autentique-se novamente."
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
            <motion.div key="confirmed" {...slideMotion} className="space-y-4">
              <AlertBanner kind="success" title="Cadastro concluído" detail={`Conta ${confirmedEmail} pronta com papel Player.`} />
              <Link
                href="/wallet"
                className="auth18-cta-emerald inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-bold"
              >
                <span>Acessar Carteira FCRED</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </motion.div>
          ) : mfaChallengeToken ? (
            <motion.form key="mfa" onSubmit={handleLoginSubmit} noValidate {...slideMotion} className="space-y-4">
              <div className="flex items-center gap-2 rounded-lg border border-[#223930] bg-[#09120f] px-3.5 py-2.5 text-xs text-[#f5f7f4]">
                <ShieldCheck aria-hidden="true" className="h-4 w-4 text-[#10c27a]" />
                <span>Autenticação TOTP obrigatória</span>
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
                <button
                  type="button"
                  onClick={() => switchTab("login")}
                  className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border border-[#274036] bg-[#0d1915] px-4 text-sm font-semibold text-[#f5f7f4]"
                >
                  <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Voltar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="auth18-cta-emerald inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full px-6 text-sm font-bold disabled:opacity-55"
                >
                  <span>{busy ? "Verificando..." : "Confirmar MFA"}</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </motion.form>
          ) : tab === "login" ? (
            <motion.form key="login" onSubmit={handleLoginSubmit} noValidate {...slideMotion} className="space-y-4">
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
              <div className="space-y-1">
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
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => switchTab("recover")}
                    className="inline-flex min-h-11 items-center text-xs font-medium text-[#d9b56a] hover:underline"
                  >
                    Esqueceu sua senha?
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="auth18-cta-emerald inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-55"
              >
                <span>{busy ? "Entrando..." : "Entrar"}</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </button>
              <p className="pt-1 text-center text-xs text-[#b4bcd0]">
                Ainda não tem conta?{" "}
                <button
                  type="button"
                  onClick={() => switchTab("register")}
                  className="inline-flex min-h-11 items-center font-semibold text-[#10c27a] hover:underline"
                >
                  Cadastre-se
                </button>
              </p>
            </motion.form>
          ) : tab === "register" ? (
            <motion.div key="register" {...slideMotion} className="space-y-3">
              <PlayerRegisterForm
                busy={busy}
                setBusy={setBusy}
                setBannerError={setBannerError}
                emitSignal={emitSignal}
                onRegistered={setConfirmedEmail}
              />
              <p className="text-center text-xs text-[#b4bcd0]">
                Já tem uma conta?{" "}
                <button
                  type="button"
                  onClick={() => switchTab("login")}
                  className="inline-flex min-h-11 items-center font-semibold text-[#10c27a] hover:underline"
                >
                  Entrar
                </button>
              </p>
            </motion.div>
          ) : (
            <motion.form key="recover" onSubmit={handleRecoverSubmit} noValidate {...slideMotion} className="space-y-4">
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
              <button
                type="submit"
                disabled={busy}
                className="auth18-cta-emerald inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-55"
              >
                <span>{busy ? "Enviando..." : "Enviar solicitação"}</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </button>
              <p className="text-center text-xs text-[#b4bcd0]">
                <button
                  type="button"
                  onClick={() => switchTab("login")}
                  className="inline-flex min-h-11 items-center font-semibold text-[#d9b56a] hover:underline"
                >
                  Voltar para Entrar
                </button>
              </p>
            </motion.form>
          )}
        </AnimatePresence>
      </section>

      {/* Barra discreta de avaliação fora do card */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#b4bcd0]">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/auth-preview" className="inline-flex min-h-11 items-center font-semibold text-[#f5f7f4] hover:text-[#10c27a]">
            Comparar 3 propostas
          </Link>
          <Link href="/login" className="inline-flex min-h-11 items-center hover:text-[#f5f7f4]">
            /login atual
          </Link>
        </div>
        <button
          type="button"
          onClick={() => setSimulatedExpired((v) => !v)}
          className="inline-flex min-h-11 items-center rounded-md border border-[#243931] bg-[#0b1411] px-3 text-xs font-medium text-[#b4bcd0] hover:border-[#d9b56a] hover:text-[#f5f7f4]"
        >
          {simulatedExpired ? "Ocultar expirada" : "Simular expirada"}
        </button>
      </div>
    </div>
  );
}
