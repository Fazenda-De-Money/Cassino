"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useToast } from "@/components/providers/ToastProvider";
import { resolveSafeAdminRedirect } from "@/lib/auth/safe-admin-redirect";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import type { Role } from "@/lib/types";

export type AdminProposalId = "emerald-entrance" | "guardians" | "emerald-motion";

export type AdminSceneSignal =
  | "idle"
  | "focus-identity"
  | "focus-password"
  | "loading"
  | "error"
  | "mfa"
  | "recover"
  | "session-expired"
  | "confirmed";

export function useAdminMotionCapability() {
  const [staticFallback, setStaticFallback] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const params = new URLSearchParams(window.location.search);
    const nav = navigator as Navigator & { deviceMemory?: number };
    const lowHw =
      (typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 2) ||
      (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2);

    const update = () => setStaticFallback(params.get("static") === "1" || mq.matches || lowHw);
    update();
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }
    return undefined;
  }, []);

  return staticFallback;
}

interface AdminAuthEngineProps {
  staticFallback: boolean;
  onSceneSignal?: (signal: AdminSceneSignal) => void;
  title: string;
  subtitle: string;
}

export function AdminAuthEngine({
  staticFallback,
  onSceneSignal,
  title,
  subtitle,
}: AdminAuthEngineProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { pushToast } = useToast();

  const [mode, setMode] = useState<"login" | "recover">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [recoverEmail, setRecoverEmail] = useState("");
  const [recoverInfo, setRecoverInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reason = searchParams.get("reason");
  const sessionExpired = reason === "session_expired";
  const mfaRequiredReason = reason === "mfa_required";
  const safeNext = resolveSafeAdminRedirect(searchParams.get("next"));
  const emitSignal = (s: AdminSceneSignal) => onSceneSignal?.(s);

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    emitSignal("loading");

    try {
      if (mfaChallengeToken) {
        const res = await apiFetch<{ user: { role: Role } }>("/api/v1/auth/mfa/verify", {
          method: "POST",
          body: JSON.stringify({ mfaChallengeToken, totpCode: totpCode.trim() }),
        });
        if (res.user.role === "PLAYER") {
          setError("Conta de jogador não possui acesso ao console administrativo.");
          emitSignal("error");
          return;
        }
        emitSignal("confirmed");
        pushToast({ kind: "success", title: "Sessão administrativa autenticada" });
        router.replace(safeNext);
        return;
      }

      const res = await apiFetch<{ mfaRequired: boolean; mfaChallengeToken?: string }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });

      if (res.mfaRequired && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
        emitSignal("mfa");
        pushToast({ kind: "info", title: "Informe o código TOTP do autenticador" });
        return;
      }

      emitSignal("error");
      setError("Desafio MFA obrigatório ausente na resposta do servidor.");
    } catch (err) {
      emitSignal("error");
      setError(err instanceof ApiClientError ? err.message : "Falha na autenticação administrativa.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRecoverSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setRecoverInfo(null);
    setBusy(true);
    emitSignal("loading");
    try {
      const res = await apiFetch<{ message: string }>("/api/v1/auth/password-reset/request", {
        method: "POST",
        body: JSON.stringify({ email: recoverEmail.trim() }),
      });
      emitSignal("confirmed");
      setRecoverInfo(res.message);
    } catch (err) {
      emitSignal("error");
      setError(err instanceof ApiClientError ? err.message : "Erro ao solicitar recuperação.");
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

  return (
    <section
      aria-label="Autenticação Administrativa Esmeralda Bet"
      className="adm18-glass-card w-full p-6 text-[#f5f7f4] sm:p-8"
    >
      <div className="mb-5 flex flex-col items-center text-center">
        <img
          src="/art/auth-18c/brand/esmeralda-bet-emblem.webp"
          alt="Esmeralda Bet"
          width={64}
          height={64}
          className="h-15 w-15 object-contain"
        />
        <p className="mt-2 text-lg font-bold tracking-[0.14em] text-[#f5f7f4]">ESMERALDA</p>
        <div className="mt-0.5 flex items-center gap-2">
          <span aria-hidden="true" className="adm18-gold-bar-left" />
          <span className="text-xs font-bold tracking-[0.24em] text-[#d9b56a]">BET</span>
          <span aria-hidden="true" className="adm18-gold-bar-right" />
        </div>
        <p className="mt-2 font-mono text-[11px] font-semibold text-[#d9b56a]">Console Administrativo · MFA</p>
        <h1 className="adm18-heading-modern mt-2 text-xl font-bold text-[#f5f7f4] sm:text-2xl">
          {mfaChallengeToken ? "Verificação MFA (TOTP)" : mode === "recover" ? "Recuperar Acesso" : title}
        </h1>
        <p className="mt-1 text-xs text-[#b7cfc3] sm:text-sm">
          {mfaChallengeToken ? "Digite os 6 dígitos do seu autenticador" : subtitle}
        </p>
      </div>

      {sessionExpired && !error ? (
        <div role="status" className="mb-4 rounded-2xl border border-[#d9b56a]/45 bg-[#d9b56a]/12 px-4 py-2.5 text-xs text-[#f6de9d]">
          Sessão administrativa expirada. Reautentique-se com MFA.
        </div>
      ) : mfaRequiredReason && !error ? (
        <div role="status" className="mb-4 rounded-2xl border border-[#d9b56a]/45 bg-[#d9b56a]/12 px-4 py-2.5 text-xs text-[#f6de9d]">
          Verificação em duas etapas obrigatória para acessar o painel administrativo.
        </div>
      ) : null}

      {error ? (
        <motion.div
          role="alert"
          animate={staticFallback ? undefined : { x: [0, -5, 5, -3, 0] }}
          transition={{ duration: 0.22 }}
          className="mb-4 rounded-2xl border border-[#ff727a]/65 bg-[#63151d]/75 px-4 py-2.5 text-xs font-medium text-[#ffd6d8]"
        >
          {error}
        </motion.div>
      ) : null}

      <AnimatePresence mode="wait" initial={false}>
        {mfaChallengeToken ? (
          <motion.form key="adm-mfa" onSubmit={handleLoginSubmit} {...slideMotion} className="space-y-4">
            <label className="block">
              <span className="sr-only">Código TOTP</span>
              <div className="adm18-pill-shell flex items-center px-3.5">
                <ShieldCheck aria-hidden="true" className="mr-2.5 h-4 w-4 text-[#9fc1b2]" />
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={totpCode}
                  onFocus={() => emitSignal("mfa")}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="Código TOTP (6 dígitos)"
                  className="min-h-12 w-full bg-transparent font-mono text-sm tracking-widest text-[#f5f7f4] placeholder:text-[#9ec2b2] focus:outline-none"
                />
              </div>
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setMfaChallengeToken(null);
                  setTotpCode("");
                  emitSignal("idle");
                }}
                className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border border-[#2c5342] bg-[#071611] px-4 text-sm font-semibold text-[#f5f7f4]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Voltar
              </button>
              <button type="submit" disabled={busy} className="adm18-pill-cta inline-flex flex-1 items-center justify-center gap-2 px-6 text-sm disabled:opacity-55">
                <span>{busy ? "Verificando..." : "Confirmar"}</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          </motion.form>
        ) : mode === "login" ? (
          <motion.form key="adm-login" onSubmit={handleLoginSubmit} {...slideMotion} className="space-y-3.5">
            <label className="block">
              <span className="sr-only">E-mail corporativo</span>
              <div className="adm18-pill-shell flex items-center px-3.5">
                <Mail aria-hidden="true" className="mr-2.5 h-4 w-4 shrink-0 text-[#9fc1b2]" />
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onFocus={() => emitSignal("focus-identity")}
                  onBlur={() => emitSignal("idle")}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="E-mail corporativo"
                  className="min-h-12 w-full bg-transparent text-sm text-[#f5f7f4] placeholder:text-[#9ec2b2] focus:outline-none"
                />
              </div>
            </label>
            <div>
              <label className="block">
                <span className="sr-only">Senha administrativa</span>
                <div className="adm18-pill-shell relative flex items-center px-3.5">
                  <Lock aria-hidden="true" className="mr-2.5 h-4 w-4 shrink-0 text-[#9fc1b2]" />
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onFocus={() => emitSignal("focus-password")}
                    onBlur={() => emitSignal("idle")}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Senha administrativa"
                    className="min-h-12 w-full bg-transparent pr-11 text-sm text-[#f5f7f4] placeholder:text-[#9ec2b2] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-1 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-[#b4d0c3] hover:text-[#f5f7f4]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </label>
              <div className="mt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setMode("recover");
                    setError(null);
                    emitSignal("recover");
                  }}
                  className="inline-flex min-h-11 items-center px-1 text-xs font-medium text-[#d9b56a] hover:underline"
                >
                  Esqueceu sua senha?
                </button>
              </div>
            </div>
            <button type="submit" disabled={busy} className="adm18-pill-cta inline-flex w-full items-center justify-center gap-2 px-6 text-sm disabled:opacity-55">
              <span>{busy ? "Autenticando..." : "Entrar"}</span>
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </button>
          </motion.form>
        ) : (
          <motion.form key="adm-recover" onSubmit={handleRecoverSubmit} {...slideMotion} className="space-y-4">
            {recoverInfo ? (
              <div className="rounded-2xl border border-[#10c27a]/50 bg-[#0a5b3f]/35 px-4 py-3 text-xs text-[#bafce0]">
                {recoverInfo}
              </div>
            ) : null}
            <label className="block">
              <span className="sr-only">E-mail administrativo</span>
              <div className="adm18-pill-shell flex items-center px-3.5">
                <Mail aria-hidden="true" className="mr-2.5 h-4 w-4 shrink-0 text-[#9fc1b2]" />
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={recoverEmail}
                  onFocus={() => emitSignal("recover")}
                  onChange={(e) => setRecoverEmail(e.target.value)}
                  placeholder="E-mail administrativo"
                  className="min-h-12 w-full bg-transparent text-sm text-[#f5f7f4] placeholder:text-[#9ec2b2] focus:outline-none"
                />
              </div>
            </label>
            <button type="submit" disabled={busy} className="adm18-pill-cta inline-flex w-full items-center justify-center gap-2 px-6 text-sm disabled:opacity-55">
              <span>{busy ? "Processando..." : "Enviar"}</span>
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </button>
            <p className="text-center text-xs text-[#c7dbd1]">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                  setRecoverInfo(null);
                  emitSignal("idle");
                }}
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
