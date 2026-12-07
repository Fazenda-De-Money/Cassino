"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { PlayerAuthEngine } from "./PlayerAuthEngine";
import type { AuthPanelTab, SceneSignal } from "./types";
import { useMotionCapability } from "./useMotionCapability";

interface EmeraldEntranceSceneProps {
  initialReason?: string | null;
  initialMode?: AuthPanelTab;
}

const SIGNAL_GLOW: Record<SceneSignal, string> = {
  idle: "rgba(22, 179, 100, 0.24)",
  "focus-identity": "rgba(201, 166, 107, 0.34)",
  "focus-password": "rgba(12, 124, 67, 0.36)",
  "password-visible": "rgba(229, 181, 77, 0.35)",
  loading: "rgba(22, 179, 100, 0.45)",
  error: "rgba(200, 35, 51, 0.36)",
  mfa: "rgba(201, 166, 107, 0.4)",
  recover: "rgba(180, 188, 208, 0.28)",
  "session-expired": "rgba(229, 181, 77, 0.38)",
  confirmed: "rgba(22, 179, 100, 0.5)",
};

export function EmeraldEntranceScene({ initialReason, initialMode }: EmeraldEntranceSceneProps) {
  const { staticFallback } = useMotionCapability();
  const [signal, setSignal] = useState<SceneSignal>("idle");

  return (
    <div
      data-auth-proposal="emerald-entrance"
      data-auth-static={staticFallback ? "true" : "false"}
      className="auth18-stage-deco relative min-h-screen overflow-x-clip px-4 py-6 sm:px-6 lg:px-10"
    >
      {/* Veios discretos de mármore negro e pórtico Art Déco em camadas */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="auth18-anim-camera absolute inset-0 opacity-75"
          style={{
            background: `radial-gradient(circle at 28% 36%, ${SIGNAL_GLOW[signal]}, transparent 58%)`,
          }}
        />
        <svg viewBox="0 0 1200 900" className="h-full w-full opacity-55" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="decoBrass" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#8a6c3a" stopOpacity="0.25" />
              <stop offset="50%" stopColor="#e5c787" stopOpacity="0.78" />
              <stop offset="100%" stopColor="#6f552d" stopOpacity="0.2" />
            </linearGradient>
          </defs>
          <rect x="64" y="48" width="1072" height="804" fill="none" stroke="url(#decoBrass)" strokeWidth="1.2" />
          <path d="M120 852 V280 L240 120 H540 L660 280 V852" fill="none" stroke="url(#decoBrass)" strokeWidth="1.5" />
          <path d="M156 852 V300 L260 156 H520 L624 300 V852" fill="none" stroke="#16b364" strokeOpacity="0.32" strokeWidth="1.1" />
          <line x1="390" y1="72" x2="390" y2="210" stroke="url(#decoBrass)" strokeWidth="1.2" />
          <polygon points="390,108 424,148 390,188 356,148" fill="#0d3525" stroke="#c9a66b" strokeWidth="1.4" />
          <path d="M90 660 L210 540 M90 710 L240 560 M570 540 L690 660" stroke="#c9a66b" strokeOpacity="0.25" strokeWidth="1" />
        </svg>
        <div
          className="auth18-anim-brass absolute -top-24 left-0 h-[140%] w-64 -rotate-12 opacity-30"
          style={{
            background: "linear-gradient(90deg, transparent, rgba(229, 199, 135, 0.14), transparent)",
          }}
        />
      </div>

      <main className="relative z-10 mx-auto grid min-h-[calc(100vh-3rem)] max-w-6xl items-center gap-6 lg:grid-cols-12 lg:gap-10">
        {/* Coluna Art Déco institucional (compacta no mobile, arquitetônica no desktop) */}
        <motion.aside
          initial={staticFallback ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
          className="flex flex-col justify-between rounded-2xl border border-[#c9a66b]/30 bg-[#0b110f]/90 p-5 sm:p-7 lg:col-span-6 lg:min-h-[540px]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#c9a66b]/25 pb-4">
            <span className="text-xs font-semibold text-[#e5c787]">Proposta A · The Emerald Entrance</span>
            <span className="rounded-full border border-[#16b364]/45 bg-[#16b364]/12 px-2.5 py-1 text-xs font-medium text-[#7fe3ad]">
              Estado: {signal}
            </span>
          </div>

          <div className="my-5 space-y-3 lg:my-8">
            <p className="text-sm font-medium text-[#c9a66b]">Mármore Negro · Latão Escovado · Esmeralda</p>
            <h2 className="auth18-display-heading text-2xl font-bold leading-tight text-[#f7f8fa] sm:text-4xl">
              Pórtico institucional com geometria Art Déco.
            </h2>
            <p className="max-w-[52ch] text-sm leading-relaxed text-[#b4bcd0]">
              Moldura arquitetônica de alto contraste sem brilho excessivo. O foco visual converge direto para o painel
              de acesso sem atrasar o preenchimento do formulário.
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-3 border-t border-[#c9a66b]/25 pt-4 text-xs">
            <div>
              <dt className="text-[#b4bcd0]">Iluminação</dt>
              <dd className="mt-0.5 font-semibold text-[#f7f8fa]">Reflexo metálico contínuo</dd>
            </div>
            <div>
              <dt className="text-[#b4bcd0]">Segurança ativa</dt>
              <dd className="mt-0.5 font-semibold text-[#f7f8fa]">PAM + CSRF + MFA TOTP</dd>
            </div>
          </dl>
        </motion.aside>

        <motion.div
          initial={staticFallback ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
          className="lg:col-span-6"
        >
          <PlayerAuthEngine
            variant="emerald-entrance"
            initialMode={initialMode}
            initialReason={initialReason}
            staticFallback={staticFallback}
            onSceneSignal={setSignal}
            title="Acesso ao Pórtico"
            subtitle="Entre com sua conta privada ou crie um cadastro simplificado com nome, sobrenome e e-mail."
          />
        </motion.div>
      </main>
    </div>
  );
}
