"use client";

import { motion } from "motion/react";
import { Suspense, useState } from "react";
import {
  AdminAuthEngine,
  type AdminProposalId,
  type AdminSceneSignal,
  useAdminMotionCapability,
} from "./AdminAuthEngine";

const PROPOSAL_META: Record<
  AdminProposalId,
  {
    badge: string;
    eyebrow: string;
    heading: string;
    copy: string;
    formTitle: string;
    formSubtitle: string;
    bg: string;
    border: string;
    accent: string;
  }
> = {
  "emerald-entrance": {
    badge: "Proposta A · Admin Art Déco",
    eyebrow: "Mármore Negro · Latão Escovado · Controle Institucional",
    heading: "Pórtico administrativo com autoridade e contraste.",
    copy: "Arquitetura institucional de alta legibilidade para operadores financeiros, segurança e compliance.",
    formTitle: "Acesso Operacional",
    formSubtitle: "Autenticação corporativa com MFA TOTP obrigatório e auditoria integral.",
    bg: "#0b1411",
    border: "border-[#d9b56a]/35",
    accent: "text-[#d9b56a]",
  },
  guardians: {
    badge: "Proposta B · Admin Sentinelas",
    eyebrow: "Tríade de Vigilância · Leitura Sóbria",
    heading: "Monitoramento simbólico sem estética lúdica.",
    copy: "Touro Obsidiana, Guardião Lynx e Lebre de Jade em silhueta contida, sinalizando apenas foco e alertas.",
    formTitle: "Console sob Custódia",
    formSubtitle: "Operação restrita à origem administrativa isolada com sessão dedicada.",
    bg: "#09120f",
    border: "border-[#10c27a]/30",
    accent: "text-[#10c27a]",
  },
  "emerald-motion": {
    badge: "Proposta C · Admin Emerald Motion (Recomendada)",
    eyebrow: "Minimalismo Editorial · Vidro Esverdeado · Fitas Escultóricas",
    heading: "Console executivo de alta serenidade operacional.",
    copy: "Desenhada especificamente para o Backoffice: uma única lâmina translúcida, tipografia editorial e zero ruído visual.",
    formTitle: "Portal Administrativo",
    formSubtitle: "Informe suas credenciais de operador para iniciar o desafio MFA TOTP.",
    bg: "#09110f",
    border: "border-[#10c27a]/28",
    accent: "text-[#10c27a]",
  },
};

export function AdminAuthScene({ proposal }: { proposal: AdminProposalId }) {
  const staticFallback = useAdminMotionCapability();
  const [signal, setSignal] = useState<AdminSceneSignal>("idle");
  const meta = PROPOSAL_META[proposal];

  const glow =
    signal === "error"
      ? "rgba(200, 35, 51, 0.30)"
      : signal === "mfa" || signal === "focus-identity"
        ? "rgba(201, 166, 107, 0.26)"
        : "rgba(22, 179, 100, 0.22)";

  return (
    <div
      data-admin-auth-proposal={proposal}
      data-auth-static={staticFallback ? "true" : "false"}
      style={{ backgroundColor: meta.bg }}
      className="relative min-h-screen overflow-x-clip px-4 py-6 text-[#f7f8fa] sm:px-6 lg:px-10"
    >
      <div
        aria-hidden="true"
        className="adm18-anim-drift pointer-events-none absolute inset-0"
        style={{ background: `radial-gradient(ellipse 68% 58% at 24% 42%, ${glow}, transparent 64%)` }}
      />

      <main className="relative z-10 mx-auto grid min-h-[calc(100vh-3rem)] max-w-6xl items-center gap-6 lg:grid-cols-12 lg:gap-10">
        <motion.aside
          initial={staticFallback ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
          className={`flex flex-col justify-between rounded-2xl border ${meta.border} bg-[#0b1210]/92 p-5 sm:p-7 lg:col-span-6 lg:min-h-[520px]`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#253730] pb-4">
            <span className={`text-xs font-semibold ${meta.accent}`}>{meta.badge}</span>
            <span className="rounded-full border border-[#2c4239] bg-[#101a16] px-2.5 py-1 text-xs text-[#cbd5e1]">
              Estado: {signal}
            </span>
          </div>

          {proposal === "guardians" ? (
            <div className="adm18-anim-breathe my-5 flex items-end justify-center gap-4 rounded-xl border border-[#1d3129] bg-[#080e0c] p-4">
              <img src="/art/auth-18c/lynx/lynx-head.webp" alt="Guardião Lynx" className="h-20 w-20 object-contain opacity-85" />
              <img src="/art/auth-18c/bull/bull-head-obsidian.webp" alt="Touro Obsidiana" className="h-24 w-24 object-contain opacity-95" />
              <img src="/art/auth-18c/hare/hare-head.webp" alt="Lebre de Jade" className="h-20 w-20 object-contain opacity-85" />
            </div>
          ) : (
            <div aria-hidden="true" className="my-5 overflow-hidden rounded-xl border border-[#1f312a] bg-[#090f0d] p-4">
              <svg viewBox="0 0 640 160" className="h-28 w-full">
                {proposal === "emerald-entrance" ? (
                  <>
                    <rect x="20" y="14" width="600" height="132" fill="none" stroke="#c9a66b" strokeOpacity="0.45" strokeWidth="1.2" />
                    <path d="M90 146 V46 L160 18 H480 L550 46 V146" fill="none" stroke="#16b364" strokeOpacity="0.55" strokeWidth="1.5" />
                    <polygon points="320,34 348,80 320,126 292,80" fill="#0d3525" stroke="#c9a66b" strokeWidth="1.3" />
                  </>
                ) : (
                  <>
                    <path d="M-10,120 C140,40 280,150 440,60 C540,12 600,45 660,25" fill="none" stroke="#16b364" strokeOpacity="0.5" strokeWidth="1.8" />
                    <path d="M-10,138 C160,62 300,164 460,78 C550,34 610,60 660,42" fill="none" stroke="#c9a66b" strokeOpacity="0.35" strokeWidth="1.2" />
                    <circle cx="190" cy="78" r="44" fill="none" stroke="#72d4a2" strokeOpacity="0.24" strokeWidth="1.2" />
                  </>
                )}
              </svg>
            </div>
          )}

          <div className="space-y-2">
            <p className={`text-xs font-medium ${meta.accent}`}>{meta.eyebrow}</p>
            <h2 className="adm18-display-heading text-2xl font-bold leading-tight sm:text-3xl">{meta.heading}</h2>
            <p className="max-w-[54ch] text-sm leading-relaxed text-[#b4bcd0]">{meta.copy}</p>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-[#253730] pt-4 text-xs">
            <div>
              <dt className="text-[#b4bcd0]">Escopo</dt>
              <dd className="mt-0.5 font-semibold text-[#f7f8fa]">Admin RBAC + MFA TOTP</dd>
            </div>
            <div>
              <dt className="text-[#b4bcd0]">Cadastro público</dt>
              <dd className="mt-0.5 font-semibold text-[#f7f8fa]">Desabilitado (403)</dd>
            </div>
          </dl>
        </motion.aside>

        <div className="lg:col-span-6">
          <Suspense fallback={<div className="min-h-[420px] rounded-2xl border border-[#253730] bg-[#0d1512]" />}>
            <AdminAuthEngine
              variant={proposal}
              staticFallback={staticFallback}
              onSceneSignal={setSignal}
              title={meta.formTitle}
              subtitle={meta.formSubtitle}
            />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
