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
  idle: "rgba(16, 194, 122, 0.28)",
  "focus-identity": "rgba(217, 181, 106, 0.32)",
  "focus-password": "rgba(10, 91, 63, 0.42)",
  "password-visible": "rgba(217, 181, 106, 0.36)",
  loading: "rgba(16, 194, 122, 0.46)",
  error: "rgba(200, 35, 51, 0.36)",
  mfa: "rgba(217, 181, 106, 0.4)",
  recover: "rgba(180, 188, 208, 0.26)",
  "session-expired": "rgba(217, 181, 106, 0.4)",
  confirmed: "rgba(16, 194, 122, 0.52)",
};

export function EmeraldEntranceScene({ initialReason, initialMode }: EmeraldEntranceSceneProps) {
  const { staticFallback } = useMotionCapability();
  const [signal, setSignal] = useState<SceneSignal>("idle");

  return (
    <div
      data-auth-proposal="emerald-entrance"
      data-auth-static={staticFallback ? "true" : "false"}
      className="auth18-stage-deco relative flex min-h-screen flex-col items-center justify-center overflow-x-clip px-4 py-8 sm:px-6"
    >
      {/* Portal circular dourado + cristais esmeralda do briefing visual */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle 540px at 50% 45%, ${SIGNAL_GLOW[signal]}, transparent 70%)`,
          }}
        />
        <svg viewBox="0 0 1440 900" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="portalGoldRing" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#d9b56a" stopOpacity="0.12" />
              <stop offset="45%" stopColor="#f5de9f" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#8a6c3a" stopOpacity="0.16" />
            </linearGradient>
            <linearGradient id="crystalLeft" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#42f5ad" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#0a5b3f" stopOpacity="0.35" />
            </linearGradient>
          </defs>
          {/* Anel dourado luminoso centralizado atrás do card */}
          <g className="auth18-ring-glow">
            <circle cx="720" cy="430" r="298" fill="none" stroke="url(#portalGoldRing)" strokeWidth="14" strokeOpacity="0.32" />
            <circle cx="720" cy="430" r="298" fill="none" stroke="url(#portalGoldRing)" strokeWidth="2.2" />
            <circle cx="720" cy="430" r="326" fill="none" stroke="#d9b56a" strokeOpacity="0.18" strokeWidth="1" />
          </g>
          {/* Cristais esmeralda emergindo da base */}
          <polygon points="150,900 218,650 288,755 256,900" fill="url(#crystalLeft)" opacity="0.58" />
          <polygon points="246,900 310,720 368,815 335,900" fill="#10c27a" fillOpacity="0.28" />
          <polygon points="1290,900 1222,645 1152,750 1184,900" fill="url(#crystalLeft)" opacity="0.58" />
          <polygon points="1194,900 1130,725 1072,820 1105,900" fill="#10c27a" fillOpacity="0.28" />
          <path d="M0,840 Q360,765 720,820 T1440,840 L1440,900 L0,900 Z" fill="#060c0a" fillOpacity="0.72" />
        </svg>
        <div
          className="auth18-anim-brass absolute -top-24 left-1/4 h-[140%] w-64 -rotate-12 opacity-25"
          style={{ background: "linear-gradient(90deg, transparent, rgba(217, 181, 106, 0.14), transparent)" }}
        />
      </div>

      <main className="relative z-10 w-full max-w-[440px]">
        <div className="mb-3 flex items-center justify-between px-1 text-xs text-[#d9b56a]">
          <span className="font-semibold">Proposta A · Portal Esmeralda</span>
          <span className="rounded-full border border-[#10c27a]/45 bg-[#10c27a]/12 px-2.5 py-0.5 font-medium text-[#7fe3ad]">
            {signal}
          </span>
        </div>

        <motion.div
          initial={staticFallback ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
        >
          <PlayerAuthEngine
            variant="emerald-entrance"
            initialMode={initialMode}
            initialReason={initialReason}
            staticFallback={staticFallback}
            onSceneSignal={setSignal}
            centeredLogo
          />
        </motion.div>
      </main>
    </div>
  );
}
