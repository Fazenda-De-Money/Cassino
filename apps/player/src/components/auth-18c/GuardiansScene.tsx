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
  triad: "Tríade",
  bull: "Touro Obsidiana",
  lynx: "Guardião Lynx",
  hare: "Lebre de Jade",
};

const LIGHT_TONE: Record<SceneSignal, string> = {
  idle: "rgba(16, 194, 122, 0.18)",
  "focus-identity": "rgba(217, 181, 106, 0.22)",
  "focus-password": "rgba(10, 91, 63, 0.24)",
  "password-visible": "rgba(217, 181, 106, 0.26)",
  loading: "rgba(16, 194, 122, 0.34)",
  error: "rgba(200, 35, 51, 0.30)",
  mfa: "rgba(217, 181, 106, 0.28)",
  recover: "rgba(16, 194, 122, 0.20)",
  "session-expired": "rgba(217, 181, 106, 0.28)",
  confirmed: "rgba(16, 194, 122, 0.40)",
};

export function GuardiansScene({ initialReason, initialMode }: GuardiansSceneProps) {
  const { staticFallback } = useMotionCapability();
  const [signal, setSignal] = useState<SceneSignal>("idle");
  const [focus, setFocus] = useState<GuardianFocus>("triad");
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (staticFallback || e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 12;
    const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 8;
    setParallax({ x: Number(nx.toFixed(2)), y: Number(ny.toFixed(2)) });
  }

  const isPrivateTyping = signal === "focus-password";
  const showBull = focus === "triad" || focus === "bull";
  const showLynx = focus === "triad" || focus === "lynx";
  const showHare = focus === "triad" || focus === "hare";

  return (
    <div
      data-auth-proposal="guardians"
      data-auth-static={staticFallback ? "true" : "false"}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setParallax({ x: 0, y: 0 })}
      className="relative flex min-h-screen items-center overflow-x-clip bg-[#0b1411] px-4 py-8 sm:px-6 lg:px-10"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src="/art/auth-18c/backdrops/sanctuary-guardians-emerald.webp"
          alt=""
          className="eb-backdrop-drift h-full w-full object-cover object-center opacity-75"
        />
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(ellipse 68% 60% at 30% 48%, ${LIGHT_TONE[signal]}, rgba(7, 14, 11, 0.72) 72%, rgba(7, 14, 11, 0.90) 100%)`,
          }}
        />
      </div>

      <main className="relative z-10 mx-auto grid w-full max-w-6xl items-center gap-6 lg:grid-cols-12 lg:gap-10">
        <section
          aria-label="Guardiões Esmeralda Bet"
          className="eb-glass-card relative overflow-hidden p-5 lg:col-span-6 lg:min-h-[540px]"
        >
          <img
            src="/art/auth-18c/bull/env-banner-jade.webp"
            alt=""
            className="auth18-anim-cloth pointer-events-none absolute -top-4 left-4 h-36 w-14 object-contain opacity-65 sm:h-48 sm:w-20"
          />
          <img
            src="/art/auth-18c/bull/env-banner-jade.webp"
            alt=""
            className="auth18-anim-cloth pointer-events-none absolute -top-4 right-4 h-36 w-14 object-contain opacity-65 sm:h-48 sm:w-20"
            style={{ animationDelay: "1.6s" }}
          />

          <div className="relative z-10 flex flex-wrap justify-center gap-1.5" role="group" aria-label="Selecionar guardião">
            {(["triad", "bull", "lynx", "hare"] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setFocus(id)}
                className={`min-h-11 rounded-full border px-3.5 text-xs font-semibold transition-colors duration-150 ${
                  focus === id
                    ? "border-[#10c27a] bg-[#10c27a] text-[#03190f]"
                    : "border-[#284b3c] bg-[#081611]/85 text-[#cfe3da] hover:border-[#d9b56a] hover:text-[#f5f7f4]"
                }`}
              >
                {GUARDIAN_LABELS[id]}
              </button>
            ))}
          </div>

          <div
            className="relative z-10 my-5 flex h-56 items-end justify-center gap-2 sm:h-72 lg:h-80"
            style={staticFallback ? undefined : { transform: `translate3d(${parallax.x}px, ${parallax.y}px, 0)` }}
          >
            {showLynx ? (
              <div className="auth18-anim-breathe relative h-44 w-28 shrink-0 sm:h-56 sm:w-36" style={{ animationDelay: "0.4s" }}>
                <img src="/art/auth-18c/lynx/lynx-arm-scroll.webp" alt="" className="absolute bottom-2 right-0 h-28 w-20 object-contain opacity-95 sm:h-36 sm:w-24" />
                <img src="/art/auth-18c/lynx/lynx-torso.webp" alt="Guardião Lynx" className="absolute bottom-0 left-2 h-32 w-24 object-contain sm:h-40 sm:w-28" />
                <img src="/art/auth-18c/lynx/lynx-arm-paw.webp" alt="" className="absolute bottom-4 left-0 h-20 w-14 object-contain" />
                <div className="auth18-anim-head absolute top-1 left-4 h-24 w-20 sm:h-28 sm:w-24">
                  <img src="/art/auth-18c/lynx/lynx-head.webp" alt="" className="h-full w-full object-contain" />
                  <span className="auth18-anim-blink absolute top-[44%] left-[28%] h-1.5 w-[42%] rounded-full bg-[#0b1411]" />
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
                  <span className="auth18-anim-blink absolute top-[47%] left-[30%] h-1.5 w-[38%] rounded-full bg-[#08100d]" />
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
                  <span className="auth18-anim-blink absolute top-[46%] left-[30%] h-1.5 w-[40%] rounded-full bg-[#0b1411]" />
                </div>
              </div>
            ) : null}
          </div>

          <p className="relative z-10 text-center text-xs leading-relaxed text-[#c6dad0]">
            Touro Obsidiana, Guardião Lynx e Lebre de Jade em vigília de acesso.
          </p>
        </section>

        <motion.div
          initial={staticFallback ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
          className="mx-auto w-full max-w-[420px] lg:col-span-6"
        >
          <PlayerAuthEngine
            initialMode={initialMode}
            initialReason={initialReason}
            staticFallback={staticFallback}
            onSceneSignal={setSignal}
          />
        </motion.div>
      </main>
    </div>
  );
}
