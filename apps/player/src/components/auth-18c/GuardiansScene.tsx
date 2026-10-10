"use client";

import { motion } from "motion/react";
import { useState, type PointerEvent } from "react";
import { PlayerAuthEngine } from "./PlayerAuthEngine";
import type { AuthPanelTab, SceneSignal } from "./types";
import { useMotionCapability } from "./useMotionCapability";

interface GuardiansSceneProps {
  initialReason?: string | null;
  initialMode?: AuthPanelTab;
}

type GuardianFocus = "triad" | "bull" | "lynx" | "hare";

const GUARDIAN_LABELS: Record<GuardianFocus, string> = {
  triad: "Tríade completa",
  bull: "Touro Obsidiana",
  lynx: "Guardião Lynx",
  hare: "Lebre de Jade",
};

const LIGHT_TONE: Record<SceneSignal, string> = {
  idle: "rgba(22, 179, 100, 0.25)",
  "focus-identity": "rgba(229, 181, 77, 0.28)",
  "focus-password": "rgba(12, 124, 67, 0.20)",
  "password-visible": "rgba(229, 181, 77, 0.34)",
  loading: "rgba(22, 179, 100, 0.48)",
  error: "rgba(200, 35, 51, 0.38)",
  mfa: "rgba(229, 181, 77, 0.38)",
  recover: "rgba(180, 188, 208, 0.26)",
  "session-expired": "rgba(229, 181, 77, 0.36)",
  confirmed: "rgba(22, 179, 100, 0.52)",
};

export function GuardiansScene({ initialReason, initialMode }: GuardiansSceneProps) {
  const { staticFallback } = useMotionCapability();
  const [signal, setSignal] = useState<SceneSignal>("idle");
  const [focus, setFocus] = useState<GuardianFocus>("triad");
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (staticFallback || e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 14;
    const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 10;
    setParallax({ x: Number(nx.toFixed(2)), y: Number(ny.toFixed(2)) });
  }

  const resetParallax = () => setParallax({ x: 0, y: 0 });
  const isPrivateTyping = signal === "focus-password";
  const showBull = focus === "triad" || focus === "bull";
  const showLynx = focus === "triad" || focus === "lynx";
  const showHare = focus === "triad" || focus === "hare";

  return (
    <div
      data-auth-proposal="guardians"
      data-auth-static={staticFallback ? "true" : "false"}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetParallax}
      className="auth18-stage-guardians relative min-h-screen overflow-x-clip px-4 py-6 sm:px-6 lg:px-10"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          background: `radial-gradient(circle at 30% 42%, ${LIGHT_TONE[signal]}, transparent 58%)`,
          opacity: isPrivateTyping ? 0.55 : 0.9,
        }}
      />

      <main className="relative z-10 mx-auto grid min-h-[calc(100vh-3rem)] max-w-6xl items-center gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Palco cinematografico dos Guardioes (T4 layered rig) */}
        <section
          aria-label="Composição animada dos Guardiões CORE_ZERO"
          className="relative overflow-hidden rounded-2xl border border-[#16b364]/30 bg-[#0b1311] p-4 sm:p-6 lg:col-span-6 lg:min-h-[560px]"
        >
          <img
            src="/art/auth-18c/bull/sanctuary-backdrop.webp"
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
            style={
              staticFallback
                ? undefined
                : { transform: `translate3d(${-parallax.x * 0.45}px, ${-parallax.y * 0.45}px, 0) scale(1.04)` }
            }
          />

          {/* Tecidos laterais em movimento */}
          <img
            src="/art/auth-18c/bull/env-banner-jade.webp"
            alt=""
            className="auth18-anim-cloth pointer-events-none absolute -top-4 left-3 h-40 w-16 object-contain opacity-65 sm:h-52 sm:w-20"
          />
          <img
            src="/art/auth-18c/bull/env-banner-jade.webp"
            alt=""
            className="auth18-anim-cloth pointer-events-none absolute -top-4 right-3 h-40 w-16 object-contain opacity-65 sm:h-52 sm:w-20"
            style={{ animationDelay: "1.6s" }}
          />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[#16b364]/20 pb-3">
            <span className="text-xs font-semibold text-[#7fe3ad]">Proposta B · The Guardians</span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Selecionar guardião em foco">
              {(["triad", "bull", "lynx", "hare"] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFocus(id)}
                  className={`min-h-11 rounded-md border px-2.5 text-xs font-semibold transition-colors duration-150 ${
                    focus === id
                      ? "border-[#16b364] bg-[#16b364] text-[#07190f]"
                      : "border-[#2a3b34] bg-[#101c18] text-[#b4bcd0] hover:border-[#c9a66b] hover:text-[#f7f8fa]"
                  }`}
                >
                  {GUARDIAN_LABELS[id]}
                </button>
              ))}
            </div>
          </div>

          {/* Camadas dos 3 personagens T4 */}
          <div
            className="relative z-10 my-4 flex h-56 items-end justify-center gap-2 sm:h-72 lg:h-80"
            style={
              staticFallback
                ? undefined
                : { transform: `translate3d(${parallax.x}px, ${parallax.y}px, 0)` }
            }
          >
            {showLynx ? (
              <div className="auth18-anim-breathe relative h-44 w-28 shrink-0 sm:h-56 sm:w-36" style={{ animationDelay: "0.4s" }}>
                <img src="/art/auth-18c/lynx/lynx-arm-scroll.webp" alt="" className="absolute bottom-2 right-0 h-28 w-20 object-contain opacity-95 sm:h-36 sm:w-24" />
                <img src="/art/auth-18c/lynx/lynx-torso.webp" alt="Guardião Lynx" className="absolute bottom-0 left-2 h-32 w-24 object-contain sm:h-40 sm:w-28" />
                <img src="/art/auth-18c/lynx/lynx-arm-paw.webp" alt="" className="absolute bottom-4 left-0 h-20 w-14 object-contain" />
                <div className="auth18-anim-head absolute top-1 left-4 h-24 w-20 sm:h-28 sm:w-24">
                  <img src="/art/auth-18c/lynx/lynx-head.webp" alt="" className="h-full w-full object-contain" />
                  <span className="auth18-anim-blink absolute top-[44%] left-[28%] h-1.5 w-[42%] rounded-full bg-[#0b1311]" />
                </div>
              </div>
            ) : null}

            {showBull ? (
              <motion.div
                animate={staticFallback ? undefined : { y: isPrivateTyping ? 4 : 0 }}
                transition={{ duration: 0.2 }}
                className="auth18-anim-breathe relative h-52 w-36 shrink-0 sm:h-68 sm:w-48"
              >
                <img src="/art/auth-18c/bull/bull-arm-left.webp" alt="" className="absolute bottom-4 left-0 h-28 w-16 object-contain sm:h-36 sm:w-20" />
                <img src="/art/auth-18c/bull/bull-arm-right.webp" alt="" className="absolute bottom-4 right-0 h-28 w-16 object-contain sm:h-36 sm:w-20" />
                <img src="/art/auth-18c/bull/bull-torso-obsidian.webp" alt="Touro Obsidiana" className="absolute bottom-0 left-5 h-36 w-26 object-contain sm:h-48 sm:w-36" />
                <div className="auth18-anim-head absolute top-0 left-7 h-28 w-22 sm:h-34 sm:w-30">
                  <img src="/art/auth-18c/bull/bull-head-obsidian.webp" alt="" className="h-full w-full object-contain" />
                  <span className="auth18-anim-blink absolute top-[47%] left-[30%] h-1.5 w-[38%] rounded-full bg-[#090d0c]" />
                </div>
                <img
                  src="/art/auth-18c/bull/bull-crystal-relic.webp"
                  alt=""
                  className="auth18-anim-ear absolute bottom-10 left-1/2 h-10 w-10 -translate-x-1/2 object-contain"
                />
              </motion.div>
            ) : null}

            {showHare ? (
              <div className="auth18-anim-breathe relative h-44 w-28 shrink-0 sm:h-56 sm:w-36" style={{ animationDelay: "0.9s" }}>
                <img src="/art/auth-18c/hare/hare-arm-left.webp" alt="" className="absolute bottom-3 left-1 h-20 w-12 object-contain" />
                <img src="/art/auth-18c/hare/hare-arm-right.webp" alt="" className="absolute bottom-3 right-1 h-20 w-12 object-contain" />
                <img src="/art/auth-18c/hare/hare-torso.webp" alt="Lebre de Jade" className="absolute bottom-0 left-4 h-30 w-20 object-contain sm:h-38 sm:w-26" />
                <div className="auth18-anim-head absolute top-3 left-5 h-22 w-18 sm:h-26 sm:w-24">
                  <img src="/art/auth-18c/hare/hare-ear-left.webp" alt="" className="auth18-anim-ear absolute -top-7 left-2 h-12 w-7 object-contain" />
                  <img src="/art/auth-18c/hare/hare-ear-right.webp" alt="" className="auth18-anim-ear absolute -top-7 right-2 h-12 w-7 object-contain" style={{ animationDelay: "0.7s" }} />
                  <img src="/art/auth-18c/hare/hare-head.webp" alt="" className="h-full w-full object-contain" />
                  <span className="auth18-anim-blink absolute top-[46%] left-[30%] h-1.5 w-[40%] rounded-full bg-[#0b1311]" />
                </div>
              </div>
            ) : null}
          </div>

          <div className="relative z-10 space-y-1.5 border-t border-[#16b364]/20 pt-4">
            <h2 className="auth18-display-heading text-xl font-bold text-[#f7f8fa] sm:text-2xl">
              Sentinela da Tríade CORE_ZERO
            </h2>
            <p className="text-xs leading-relaxed text-[#b4bcd0]">
              Touro Obsidiana, Guardião Lynx e Lebre de Jade reagem apenas ao estado da interface (foco, carregamento e
              alerta), preservando privacidade total do que você digita.
            </p>
          </div>
        </section>

        <motion.div
          initial={staticFallback ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
          className="lg:col-span-6"
        >
          <PlayerAuthEngine
            variant="guardians"
            initialMode={initialMode}
            initialReason={initialReason}
            staticFallback={staticFallback}
            onSceneSignal={setSignal}
            title="Santuário de Acesso"
            subtitle="Autenticação monitorada pela tríade de guardiões. Identificadores reais não são coletados."
          />
        </motion.div>
      </main>
    </div>
  );
}
