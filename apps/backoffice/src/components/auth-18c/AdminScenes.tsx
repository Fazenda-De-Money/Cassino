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
    backdrop: string;
    mobileBackdrop?: string;
    formTitle: string;
    formSubtitle: string;
    centered: boolean;
  }
> = {
  "emerald-entrance": {
    backdrop: "/art/auth-18c/backdrops/portal-emerald-gold.webp",
    mobileBackdrop: "/art/auth-18c/backdrops/portal-emerald-gold-mobile.webp",
    formTitle: "Acesso ao Pórtico",
    formSubtitle: "Autenticação corporativa com MFA obrigatório",
    centered: true,
  },
  guardians: {
    backdrop: "/art/auth-18c/backdrops/sanctuary-guardians-emerald.webp",
    formTitle: "Console sob Custódia",
    formSubtitle: "Operação restrita à origem administrativa",
    centered: false,
  },
  "emerald-motion": {
    backdrop: "/art/auth-18c/backdrops/editorial-silk-emerald.webp",
    formTitle: "Portal Administrativo",
    formSubtitle: "Informe suas credenciais de operador",
    centered: true,
  },
};

export function AdminAuthScene({ proposal }: { proposal: AdminProposalId }) {
  const staticFallback = useAdminMotionCapability();
  const [signal, setSignal] = useState<AdminSceneSignal>("idle");
  const meta = PROPOSAL_META[proposal];

  const glow =
    signal === "error"
      ? "rgba(200, 35, 51, 0.28)"
      : signal === "mfa" || signal === "focus-identity"
        ? "rgba(228, 183, 121, 0.22)"
        : "rgba(184, 130, 69, 0.18)";

  return (
    <div
      data-admin-auth-proposal={proposal}
      data-auth-static={staticFallback ? "true" : "false"}
      className="relative flex min-h-screen items-center justify-center overflow-x-clip bg-[#121212] px-4 py-8 text-[#f2ede7] sm:px-6 lg:px-10"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle 480px at 50% 42%, ${glow}, rgba(28, 30, 33, 0.85) 56%, #121212 100%)`,
          }}
        />
        <div
          className="adm18-anim-drift absolute -left-24 top-1/4 h-72 w-72 rounded-full opacity-50 blur-2xl"
          style={{ background: "radial-gradient(circle at 35% 35%, #e4b779 0%, #b88245 45%, #3d2410 100%)" }}
        />
        <div
          className="adm18-anim-drift absolute -right-20 bottom-1/5 h-80 w-80 rounded-full opacity-40 blur-2xl"
          style={{ background: "radial-gradient(circle at 35% 35%, #b88245 0%, #7a4a1e 52%, #1c1e21 100%)" }}
        />
      </div>

      {meta.centered ? (
        <main className="relative z-10 w-full max-w-[406px]">
          <motion.div
            initial={staticFallback ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <Suspense fallback={<div className="min-h-[420px] rounded-[24px] border border-[#34383e] bg-[#1c1e21]" />}>
              <AdminAuthEngine
                staticFallback={staticFallback}
                onSceneSignal={setSignal}
                title={meta.formTitle}
                subtitle={meta.formSubtitle}
              />
            </Suspense>
          </motion.div>
        </main>
      ) : (
        <main className="relative z-10 mx-auto grid w-full max-w-6xl items-center gap-6 lg:grid-cols-12 lg:gap-10">
          <section className="adm18-glass-card p-6 lg:col-span-6 lg:min-h-[500px] lg:flex lg:flex-col lg:justify-between">
            <div className="adm18-anim-breathe flex items-end justify-center gap-4 py-6">
              <img src="/art/auth-18c/lynx/lynx-head.webp" alt="Guardião Lynx" className="h-24 w-24 object-contain opacity-90" />
              <img src="/art/auth-18c/bull/bull-head-obsidian.webp" alt="Touro Obsidiana" className="h-32 w-32 object-contain" />
              <img src="/art/auth-18c/hare/hare-head.webp" alt="Lebre de Jade" className="h-24 w-24 object-contain opacity-90" />
            </div>
            <div className="space-y-2 border-t border-[#223930] pt-4 text-center">
              <h2 className="adm18-heading-modern text-xl font-bold text-[#f2ede7]">Tríade de Custódia Operacional</h2>
              <p className="text-xs leading-relaxed text-[#b8b8b8]">
                Autenticação restrita ao Backoffice com MFA TOTP obrigatório, cookies host-only e cadastro público desabilitado.
              </p>
            </div>
          </section>
          <div className="mx-auto w-full max-w-[406px] lg:col-span-6">
            <Suspense fallback={<div className="min-h-[420px] rounded-[24px] border border-[#34383e] bg-[#1c1e21]" />}>
              <AdminAuthEngine
                staticFallback={staticFallback}
                onSceneSignal={setSignal}
                title={meta.formTitle}
                subtitle={meta.formSubtitle}
              />
            </Suspense>
          </div>
        </main>
      )}
    </div>
  );
}
