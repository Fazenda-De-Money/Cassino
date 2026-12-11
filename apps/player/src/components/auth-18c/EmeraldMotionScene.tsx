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
  idle: "rgba(16, 194, 122, 0.14)",
  "focus-identity": "rgba(217, 181, 106, 0.18)",
  "focus-password": "rgba(10, 91, 63, 0.24)",
  "password-visible": "rgba(217, 181, 106, 0.22)",
  loading: "rgba(16, 194, 122, 0.30)",
  error: "rgba(200, 35, 51, 0.24)",
  mfa: "rgba(217, 181, 106, 0.24)",
  recover: "rgba(16, 194, 122, 0.18)",
  "session-expired": "rgba(217, 181, 106, 0.24)",
  confirmed: "rgba(16, 194, 122, 0.34)",
};

export function EmeraldMotionScene({ initialReason, initialMode }: EmeraldMotionSceneProps) {
  const { staticFallback } = useMotionCapability();
  const [signal, setSignal] = useState<SceneSignal>("idle");

  return (
    <div
      data-auth-proposal="emerald-motion"
      data-auth-static={staticFallback ? "true" : "false"}
      className="relative flex min-h-screen items-center justify-center overflow-x-clip bg-[#121212] px-4 py-8 sm:px-6"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src="/art/auth-18c/backdrops/editorial-silk-emerald.webp"
          alt=""
          className="eb-backdrop-drift h-full w-full object-cover object-center opacity-85"
        />
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(ellipse 68% 60% at 50% 48%, ${INDIRECT_LIGHT[signal]}, rgba(7, 13, 11, 0.45) 68%, rgba(7, 13, 11, 0.78) 100%)`,
          }}
        />
      </div>

      <main className="relative z-10 w-full max-w-[406px]">
        <motion.div
          initial={staticFallback ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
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
