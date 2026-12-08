"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { PlayerAuthEngine } from "./PlayerAuthEngine";
import type { AuthPanelTab, SceneSignal } from "./types";
import { useMotionCapability } from "./useMotionCapability";

interface EmeraldEntranceSceneProps {
  initialReason?: string | null;
  initialMode?: AuthPanelTab;
  nextPath?: string;
  initialResetToken?: string | null;
}

const SIGNAL_AMBIENT: Record<SceneSignal, string> = {
  idle: "rgba(16, 194, 122, 0.16)",
  "focus-identity": "rgba(217, 181, 106, 0.20)",
  "focus-password": "rgba(10, 91, 63, 0.28)",
  "password-visible": "rgba(217, 181, 106, 0.22)",
  loading: "rgba(16, 194, 122, 0.34)",
  error: "rgba(200, 35, 51, 0.28)",
  mfa: "rgba(217, 181, 106, 0.26)",
  recover: "rgba(16, 194, 122, 0.20)",
  "session-expired": "rgba(217, 181, 106, 0.28)",
  confirmed: "rgba(16, 194, 122, 0.38)",
};

export function EmeraldEntranceScene({
  initialReason,
  initialMode,
  nextPath,
  initialResetToken,
}: EmeraldEntranceSceneProps) {
  const { staticFallback } = useMotionCapability();
  const [signal, setSignal] = useState<SceneSignal>("idle");

  return (
    <div
      data-auth-proposal="emerald-entrance"
      data-auth-static={staticFallback ? "true" : "false"}
      className="relative flex min-h-screen items-center justify-center overflow-x-clip bg-[#0b1411] px-4 py-8 sm:px-6"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src="/art/auth-18c/backdrops/portal-emerald-gold.webp"
          alt=""
          className="eb-backdrop-drift hidden h-full w-full object-cover object-center sm:block"
        />
        <img
          src="/art/auth-18c/backdrops/portal-emerald-gold-mobile.webp"
          alt=""
          className="eb-backdrop-drift block h-full w-full object-cover object-center sm:hidden"
        />
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle 460px at 50% 48%, ${SIGNAL_AMBIENT[signal]}, rgba(6, 13, 10, 0.42) 66%, rgba(6, 13, 10, 0.72) 100%)`,
          }}
        />
      </div>

      <main className="relative z-10 w-full max-w-[406px]">
        <motion.div
          initial={staticFallback ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
        >
          <PlayerAuthEngine
            initialMode={initialMode}
            initialReason={initialReason}
            nextPath={nextPath}
            initialResetToken={initialResetToken}
            staticFallback={staticFallback}
            onSceneSignal={setSignal}
          />
        </motion.div>
      </main>
    </div>
  );
}
