"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { PlayerAuthEngine } from "./PlayerAuthEngine";
import type { AuthPanelTab, SceneSignal } from "./types";
import { useMotionCapability } from "./useMotionCapability";

interface EmeraldMotionSceneProps {
  initialReason?: string | null;
  initialMode?: AuthPanelTab;
}

const INDIRECT_LIGHT: Record<SceneSignal, string> = {
  idle: "rgba(22, 179, 100, 0.18)",
  "focus-identity": "rgba(114, 212, 162, 0.24)",
  "focus-password": "rgba(12, 124, 67, 0.28)",
  "password-visible": "rgba(201, 166, 107, 0.25)",
  loading: "rgba(22, 179, 100, 0.36)",
  error: "rgba(200, 35, 51, 0.30)",
  mfa: "rgba(201, 166, 107, 0.30)",
  recover: "rgba(180, 188, 208, 0.24)",
  "session-expired": "rgba(229, 181, 77, 0.28)",
  confirmed: "rgba(22, 179, 100, 0.42)",
};

export function EmeraldMotionScene({ initialReason, initialMode }: EmeraldMotionSceneProps) {
  const { staticFallback } = useMotionCapability();
  const [signal, setSignal] = useState<SceneSignal>("idle");

  return (
    <div
      data-auth-proposal="emerald-motion"
      data-auth-static={staticFallback ? "true" : "false"}
      className="auth18-stage-motion relative min-h-screen overflow-x-clip px-4 py-6 sm:px-6 lg:px-10"
    >
      {/* Formas escultoricas, tecidos fluidos e iluminacao indireta */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(ellipse 68% 58% at 24% 48%, ${INDIRECT_LIGHT[signal]}, transparent 64%)`,
          }}
        />
        <svg viewBox="0 0 1440 900" className="auth18-anim-silk h-full w-full opacity-70" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="silkEmerald" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#16b364" stopOpacity="0.24" />
              <stop offset="55%" stopColor="#9aa7a1" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0a2e21" stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id="metalRibbon" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#c9a66b" stopOpacity="0.10" />
              <stop offset="50%" stopColor="#e6ebe8" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#16b364" stopOpacity="0.22" />
            </linearGradient>
          </defs>
          <path
            d="M-60,640 C240,420 480,760 820,460 C1080,230 1280,340 1520,180 L1520,960 L-60,960 Z"
            fill="url(#silkEmerald)"
          />
          <path
            d="M-40,510 C280,330 560,620 880,360 C1140,150 1320,250 1500,120"
            fill="none"
            stroke="url(#metalRibbon)"
            strokeWidth="1.6"
          />
          <path
            d="M-40,545 C290,365 570,655 890,395 C1150,185 1330,285 1500,155"
            fill="none"
            stroke="#72d4a2"
            strokeOpacity="0.22"
            strokeWidth="1"
          />
          <circle cx="320" cy="270" r="145" fill="none" stroke="#c9a66b" strokeOpacity="0.16" strokeWidth="1" />
        </svg>
      </div>

      <main className="relative z-10 mx-auto grid min-h-[calc(100vh-3rem)] max-w-6xl items-center gap-6 lg:grid-cols-12 lg:gap-10">
        <motion.aside
          initial={staticFallback ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
          className="flex flex-col justify-between rounded-2xl border border-[#2c443b] bg-[#0b1311]/95 p-5 sm:p-7 lg:col-span-6 lg:min-h-[540px]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#253a32] pb-4">
            <span className="text-xs font-semibold text-[#7fe3ad]">Proposta C · Emerald Motion</span>
            <span className="rounded-full border border-[#324d43] bg-[#101c18] px-2.5 py-1 text-xs font-medium text-[#d4dceb]">
              Foco: {signal}
            </span>
          </div>

          <div className="my-5 space-y-3 lg:my-8">
            <p className="text-sm font-medium text-[#b4bcd0]">Minimalismo Editorial · Vidro Esverdeado · Metais</p>
            <h2 className="auth18-display-heading text-2xl font-bold leading-tight text-[#f7f8fa] sm:text-4xl">
              Sobriedade escultórica com movimento fluido discreto.
            </h2>
            <p className="max-w-[54ch] text-sm leading-relaxed text-[#b4bcd0]">
              Desenhada para leitura limpa em desktop e mobile, com uma única lâmina translúcida, luz indireta e
              contraste rigoroso sem excesso ornamental.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 border-t border-[#253a32] pt-4 text-xs">
            <div>
              <p className="text-[#b4bcd0]">Camadas blur</p>
              <p className="mt-0.5 font-semibold text-[#f7f8fa]">1 única lâmina</p>
            </div>
            <div>
              <p className="text-[#b4bcd0]">Tipografia</p>
              <p className="mt-0.5 font-semibold text-[#f7f8fa]">Noto Serif Display</p>
            </div>
            <div>
              <p className="text-[#b4bcd0]">Reduced motion</p>
              <p className="mt-0.5 font-semibold text-[#f7f8fa]">Estático nativo</p>
            </div>
          </div>
        </motion.aside>

        <motion.div
          initial={staticFallback ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
          className="lg:col-span-6"
        >
          <PlayerAuthEngine
            variant="emerald-motion"
            initialMode={initialMode}
            initialReason={initialReason}
            staticFallback={staticFallback}
            onSceneSignal={setSignal}
            title="Entrada Editorial"
            subtitle="Autenticação direta e previsível para contas privadas Player com validação instantânea."
          />
        </motion.div>
      </main>
    </div>
  );
}
