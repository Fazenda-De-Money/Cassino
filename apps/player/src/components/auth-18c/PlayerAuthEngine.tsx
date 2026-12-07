"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Lock, Mail, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { useUiStore } from "@/stores/ui-store";
import { CoreZeroEmblem } from "./CoreZeroEmblem";
import { EsmeraldaPillInput } from "./EsmeraldaPillField";
import { PlayerRegisterForm } from "./PlayerRegisterForm";
import type { AuthPanelTab, SceneSignal } from "./types";

interface PlayerAuthEngineProps {
  initialMode?: AuthPanelTab;
  initialReason?: string | null;
  staticFallback: boolean;
  onSceneSignal?: (signal: SceneSignal) => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const TAB_COPY: Record<AuthPanelTab, { heading: string; sub: string }> = {
  login: { heading: "Entrar na sua conta", sub: "Acesse a Esmeralda Bet" },
  register: { heading: "Criar sua conta", sub: "É rápido, seguro e gratuito" },
  recover: { heading: "Recuperar acesso", sub: "Informe o e-mail da conta" },
};

export function PlayerAuthEngine({
  initialMode = "login",
  initialReason = null,
  staticFallback,
  onSceneSignal,
}: PlayerAuthEngineProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const [tab, setTab] = useState<AuthPanelTab>(initialMode);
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

  const sessionExpired = initialReason === "session_expired";
  const emitSignal = (s: SceneSignal) => onSceneSignal?.(s);

  useEffect(() => {
    if (sessionExpired && !bannerError && !mfaChallengeToken) {
      emitSignal("session-expired");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionExpired]);

  function switchTab(nextTab: AuthPanelTab) {
    setTab(nextTab);
    setBannerError(null);
    setMfaChallengeToken(null);
    setRecoverTokenInfo(null);
    setConfirmedEmail(null);
    emitSignal(nextTab === "recover" ? "recover" : sessionExpired ? "session-expired" : "idle");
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
        pushToast({ kind: "success", title: "Sessão autenticada com MFA" });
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
    const passErr = loginPassword.length < 1 ? "Informe sua senha." : undefined;
    setLoginEmailErr(emailErr);
    setLoginPassErr(passErr);
    if (emailErr || passErr) {
      emitSignal("error");
      setBannerError("Revise os campos assinalados antes de entrar.");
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
      setRecoverTokenInfo(res.message ?? "Se a conta existir, a solicitação foi registrada na caixa local.");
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
        initial: { opacity: 0, x: 22 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -22 },
        transition: { duration: 0.22, ease: [0.2, 0.8, 0.2, 1] as const },
      };

  const activeCopy = TAB_COPY[tab];
  const activeSignal: SceneSignal = busy ? "loading" : bannerError ? "error" : "idle";

  return (
    <section
      aria-label="Autenticação Esmeralda Bet"
      className="eb-glass-card w-full p-6 text-[#f5f7f4] sm:p-8"
    >
      <div className="mb-5 flex flex-col items-center text-center">
        <CoreZeroEmblem signal={activeSignal} staticFallback={staticFallback} />
        <h1 className="eb-heading-modern mt-4 text-xl font-bold text-[#f5f7f4] sm:text-2xl">
          {mfaChallengeToken ? "Verificação em duas etapas" : confirmedEmail ? "Conta criada" : activeCopy.heading}
        </h1>
        <p className="mt-1 text-xs text-[#b7cfc3] sm:text-sm">
          {mfaChallengeToken ? "Informe o código TOTP de 6 dígitos" : activeCopy.sub}
        </p>
      </div>

      {sessionExpired && !bannerError ? (
        <div role="status" className="mb-4 rounded-2xl border border-[#d9b56a]/45 bg-[#d9b56a]/12 px-4 py-2.5 text-xs text-[#f6de9d]">
          Sua sessão expirou. Autentique-se novamente.
        </div>
      ) : null}

      {bannerError ? (
        <motion.div
          role="alert"
          animate={staticFallback ? undefined : { x: [0, -5, 5, -3, 0] }}
          transition={{ duration: 0.22 }}
          className="mb-4 rounded-2xl border border-[#ff727a]/65 bg-[#63151d]/75 px-4 py-2.5 text-xs font-medium text-[#ffd6d8]"
        >
          {bannerError}
        </motion.div>
      ) : null}

      <AnimatePresence mode="wait" initial={false}>
        {confirmedEmail ? (
          <motion.div key="confirmed" {...slideMotion} className="space-y-4">
            <div className="rounded-2xl border border-[#10c27a]/55 bg-[#0a5b3f]/40 px-4 py-3 text-center text-xs text-[#bafce0]">
              Cadastro de <strong>{confirmedEmail}</strong> concluído com papel Player.
            </div>
            <Link href="/wallet" className="eb-pill-cta inline-flex w-full items-center justify-center gap-2 px-6 text-sm">
              <span>Acessar Carteira</span>
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </motion.div>
        ) : mfaChallengeToken ? (
          <motion.form key="mfa" onSubmit={handleLoginSubmit} noValidate {...slideMotion} className="space-y-4">
            <EsmeraldaPillInput
              label="Código TOTP"
              icon={<ShieldCheck className="h-4 w-4" />}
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
                className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border border-[#2c5342] bg-[#071611] px-4 text-sm font-semibold text-[#f5f7f4]"
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Voltar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="eb-pill-cta inline-flex flex-1 items-center justify-center gap-2 px-6 text-sm disabled:opacity-55"
              >
                <span>{busy ? "Verificando..." : "Confirmar MFA"}</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          </motion.form>
        ) : tab === "login" ? (
          <motion.form key="login" onSubmit={handleLoginSubmit} noValidate {...slideMotion} className="space-y-3.5">
            <EsmeraldaPillInput
              label="E-mail"
              icon={<Mail className="h-4 w-4" />}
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
              placeholder="E-mail"
            />
            <div>
              <EsmeraldaPillInput
                label="Senha"
                icon={<Lock className="h-4 w-4" />}
                isPassword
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
                placeholder="Senha"
              />
              <div className="mt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => switchTab("recover")}
                  className="inline-flex min-h-11 items-center px-1 text-xs font-medium text-[#d9b56a] hover:underline"
                >
                  Esqueceu sua senha?
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="eb-pill-cta inline-flex w-full items-center justify-center gap-2 px-6 text-sm disabled:cursor-not-allowed disabled:opacity-55"
            >
              <span>{busy ? "Entrando..." : "Entrar"}</span>
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </button>
            <p className="pt-1 text-center text-xs text-[#c7dbd1]">
              Ainda não tem conta?{" "}
              <button
                type="button"
                onClick={() => switchTab("register")}
                className="inline-flex min-h-11 items-center font-semibold text-[#d9b56a] hover:underline"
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
            <p className="text-center text-xs text-[#c7dbd1]">
              Já tem uma conta?{" "}
              <button
                type="button"
                onClick={() => switchTab("login")}
                className="inline-flex min-h-11 items-center font-semibold text-[#d9b56a] hover:underline"
              >
                Entrar
              </button>
            </p>
          </motion.div>
        ) : (
          <motion.form key="recover" onSubmit={handleRecoverSubmit} noValidate {...slideMotion} className="space-y-4">
            {recoverTokenInfo ? (
              <div className="rounded-2xl border border-[#10c27a]/50 bg-[#0a5b3f]/35 px-4 py-3 text-xs text-[#bafce0]">
                {recoverTokenInfo}
              </div>
            ) : null}
            <EsmeraldaPillInput
              label="E-mail da conta"
              icon={<Mail className="h-4 w-4" />}
              type="email"
              autoComplete="email"
              required
              value={recoverEmail}
              onFocus={() => emitSignal("recover")}
              onChange={(e) => setRecoverEmail(e.target.value)}
              placeholder="E-mail da conta"
            />
            <button
              type="submit"
              disabled={busy}
              className="eb-pill-cta inline-flex w-full items-center justify-center gap-2 px-6 text-sm disabled:opacity-55"
            >
              <span>{busy ? "Enviando..." : "Enviar"}</span>
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </button>
            <p className="text-center text-xs text-[#c7dbd1]">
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
  );
}
