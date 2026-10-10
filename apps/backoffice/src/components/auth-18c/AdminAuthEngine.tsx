"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, ShieldCheck } from "lucide-react";
import Link from "next/link";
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
    if (typeof window === "undefined") return;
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

const PANEL_CLASSES: Record<AdminProposalId, string> = {
  "emerald-entrance": "adm18-panel-deco",
  guardians: "adm18-panel-watch",
  "emerald-motion": "adm18-panel-editorial",
};

interface AdminAuthEngineProps {
  variant: AdminProposalId;
  staticFallback: boolean;
  onSceneSignal?: (signal: AdminSceneSignal) => void;
  title: string;
  subtitle: string;
}

export function AdminAuthEngine({
  variant,
  staticFallback,
  onSceneSignal,
  title,
  subtitle,
}: AdminAuthEngineProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { pushToast } = useToast();

  const [mode, setMode] = useState<"login" | "recover">("login");
  const [simulatedExpired, setSimulatedExpired] = useState(searchParams.get("reason") === "session_expired");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [recoverEmail, setRecoverEmail] = useState("");
  const [recoverInfo, setRecoverInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
        initial: { opacity: 0, x: 16 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -16 },
        transition: { duration: 0.22, ease: [0.2, 0.8, 0.2, 1] as const },
      };

  return (
    <div className="w-full space-y-3">
      <section
        aria-label="Autenticação Administrativa Esmeralda Bet"
        className={`${PANEL_CLASSES[variant]} w-full rounded-2xl p-5 text-[#f5f7f4] sm:p-7`}
      >
        <div className="mb-4 flex flex-col items-center text-center">
          <div className="flex items-center gap-2.5">
            <img
              src="/art/auth-18c/brand/esmeralda-bet-emblem.webp"
              alt=""
              width={44}
              height={44}
              className="h-11 w-11 object-contain"
            />
            <img
              src="/art/auth-18c/brand/esmeralda-bet-logo.webp"
              alt="Esmeralda Bet"
              width={185}
              height={56}
              className="h-9 w-auto object-contain"
            />
          </div>
          <p className="mt-2 font-mono text-xs font-semibold text-[#d9b56a]">
            Console Administrativo · MFA Obrigatório
          </p>
          <h1 className="adm18-display-heading mt-1 text-2xl font-bold tracking-tight text-[#f5f7f4]">{title}</h1>
          <p className="mt-1 max-w-[54ch] text-xs leading-relaxed text-[#b4bcd0] sm:text-sm">{subtitle}</p>
        </div>

        {!mfaChallengeToken ? (
          <div role="tablist" aria-label="Modo administrativo" className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-[#223930] bg-[#08100d] p-1">
            {(
              [
                { id: "login", label: "Autenticar Operador" },
                { id: "recover", label: "Recuperar Senha" },
              ] as const
            ).map((item) => {
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setMode(item.id);
                    setError(null);
                    setRecoverInfo(null);
                    emitSignal(item.id === "recover" ? "recover" : "idle");
                  }}
                  className="relative min-h-11 rounded-lg px-3 text-xs font-semibold sm:text-sm"
                >
                  {active ? (
                    <motion.span
                      layoutId={`adm18-tab-${variant}`}
                      transition={staticFallback ? { duration: 0 } : { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
                      className="absolute inset-0 rounded-lg bg-[#10c27a]"
                    />
                  ) : null}
                  <span className={`relative z-10 ${active ? "font-bold text-[#041a10]" : "text-[#b4bcd0]"}`}>{item.label}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        {simulatedExpired && !error ? (
          <div role="status" className="mb-4 rounded-lg border border-[#d9b56a]/50 bg-[#d9b56a]/10 px-4 py-3 text-xs text-[#f5de9f]">
            Sessão administrativa expirada ou revogada. Reautenticação obrigatória com TOTP.
          </div>
        ) : null}

        {error ? (
          <motion.div
            role="alert"
            animate={staticFallback ? undefined : { x: [0, -5, 5, -3, 0] }}
            transition={{ duration: 0.22 }}
            className="mb-4 rounded-lg border border-[#ff8589]/55 bg-[#c82333]/18 px-4 py-3 text-xs font-semibold text-[#ffd1d3]"
          >
            {error}
          </motion.div>
        ) : null}

        <AnimatePresence mode="wait" initial={false}>
          {mfaChallengeToken ? (
            <motion.form key="adm-mfa" onSubmit={handleLoginSubmit} {...slideMotion} className="space-y-4">
              <div className="flex items-center gap-2 rounded-lg border border-[#223930] bg-[#08100d] px-3.5 py-2.5 text-xs text-[#f5f7f4]">
                <ShieldCheck aria-hidden="true" className="h-4 w-4 text-[#10c27a]" />
                <span>Verificação TOTP obrigatória</span>
              </div>
              <label className="block space-y-1.5">
                <span className="block text-sm font-semibold text-[#f5f7f4]">Código TOTP (6 dígitos)</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={totpCode}
                  onFocus={() => emitSignal("mfa")}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  className="min-h-12 w-full rounded-md border border-[#284238] bg-[#08100d] px-3.5 font-mono text-base tracking-widest text-[#f5f7f4]"
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMfaChallengeToken(null);
                    setTotpCode("");
                    emitSignal("idle");
                  }}
                  className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#284238] bg-[#0d1915] px-4 text-sm font-semibold text-[#f5f7f4]"
                >
                  <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" /> Voltar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="adm18-cta-emerald inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full px-6 text-sm font-bold disabled:opacity-55"
                >
                  <span>{busy ? "Verificando..." : "Confirmar MFA"}</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </motion.form>
          ) : mode === "login" ? (
            <motion.form key="adm-login" onSubmit={handleLoginSubmit} {...slideMotion} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="block text-sm font-semibold text-[#f5f7f4]">E-mail corporativo (sintético)</span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onFocus={() => emitSignal("focus-identity")}
                  onBlur={() => emitSignal("idle")}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="superadmin@lab.igaming.test"
                  className="min-h-12 w-full rounded-md border border-[#284238] bg-[#08100d] px-3.5 text-base text-[#f5f7f4] placeholder:text-[#86948e]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="block text-sm font-semibold text-[#f5f7f4]">Senha administrativa</span>
                <div className="relative flex items-center">
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onFocus={() => emitSignal("focus-password")}
                    onBlur={() => emitSignal("idle")}
                    onChange={(e) => setPassword(e.target.value)}
                    className="min-h-12 w-full rounded-md border border-[#284238] bg-[#08100d] px-3.5 pr-12 text-base text-[#f5f7f4]"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-0.5 inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-[#b4bcd0] hover:text-[#f5f7f4]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="adm18-cta-emerald inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-bold disabled:opacity-55"
              >
                <span>{busy ? "Autenticando..." : "Autenticar no Console"}</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </motion.form>
          ) : (
            <motion.form key="adm-recover" onSubmit={handleRecoverSubmit} {...slideMotion} className="space-y-4">
              {recoverInfo ? (
                <div className="rounded-lg border border-[#10c27a]/45 bg-[#10c27a]/12 px-4 py-3 text-xs text-[#a5efc6]">
                  {recoverInfo}
                </div>
              ) : null}
              <label className="block space-y-1.5">
                <span className="block text-sm font-semibold text-[#f5f7f4]">E-mail administrativo</span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={recoverEmail}
                  onFocus={() => emitSignal("recover")}
                  onChange={(e) => setRecoverEmail(e.target.value)}
                  placeholder="operador@lab.igaming.test"
                  className="min-h-12 w-full rounded-md border border-[#284238] bg-[#08100d] px-3.5 text-base text-[#f5f7f4]"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="adm18-cta-emerald inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-bold disabled:opacity-55"
              >
                <span>{busy ? "Processando..." : "Solicitar recuperação"}</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </motion.form>
          )}
        </AnimatePresence>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#b4bcd0]">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/auth-preview" className="inline-flex min-h-11 items-center font-semibold text-[#f5f7f4] hover:text-[#10c27a]">
            Comparar 3 propostas Admin
          </Link>
          <Link href="/login" className="inline-flex min-h-11 items-center hover:text-[#f5f7f4]">
            /login atual
          </Link>
        </div>
        <button
          type="button"
          onClick={() => {
            const next = !simulatedExpired;
            setSimulatedExpired(next);
            emitSignal(next ? "session-expired" : "idle");
          }}
          className="inline-flex min-h-11 items-center rounded-md border border-[#243931] bg-[#0b1411] px-3 text-xs font-medium text-[#b4bcd0] hover:border-[#d9b56a] hover:text-[#f5f7f4]"
        >
          {simulatedExpired ? "Ocultar expirada" : "Simular expirada"}
        </button>
      </div>
    </div>
  );
}
