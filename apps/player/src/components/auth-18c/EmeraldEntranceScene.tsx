"use client";

import { motion } from "motion/react";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { resolveSafeRedirectPath } from "@/lib/auth/safe-redirect";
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
  idle: "rgba(184, 130, 69, 0.18)",
  "focus-identity": "rgba(228, 183, 121, 0.22)",
  "focus-password": "rgba(122, 74, 30, 0.26)",
  "password-visible": "rgba(228, 183, 121, 0.22)",
  loading: "rgba(184, 130, 69, 0.30)",
  error: "rgba(200, 35, 51, 0.28)",
  mfa: "rgba(228, 183, 121, 0.26)",
  recover: "rgba(184, 130, 69, 0.20)",
  "session-expired": "rgba(228, 183, 121, 0.28)",
  confirmed: "rgba(184, 130, 69, 0.34)",
};

interface AuthQueryValues {
  reason: string | null;
  nextPath: string;
  resetToken: string | null;
}

/** Ponte isolada para useSearchParams() sem suspender o SSR das rotas de acesso. */
function AuthQuerySync({ onSync }: { onSync: (values: AuthQueryValues) => void }) {
  const searchParams = useSearchParams();
  const expired =
    searchParams.get("reason") === "session_expired" || searchParams.get("expired") === "1";
  const nextRaw = searchParams.get("next");
  const token = searchParams.get("token");

  useEffect(() => {
    onSync({
      reason: expired ? "session_expired" : null,
      nextPath: resolveSafeRedirectPath(nextRaw, "/wallet"),
      resetToken: token,
    });
  }, [expired, nextRaw, token, onSync]);

  return null;
}

export function EmeraldEntranceScene({
  initialReason = null,
  initialMode,
  nextPath = "/wallet",
  initialResetToken = null,
}: EmeraldEntranceSceneProps) {
  const { staticFallback } = useMotionCapability();
  const [signal, setSignal] = useState<SceneSignal>("idle");
  const [queryValues, setQueryValues] = useState<AuthQueryValues>({
    reason: initialReason,
    nextPath,
    resetToken: initialResetToken,
  });

  const handleQuerySync = useCallback(
    (values: AuthQueryValues) => {
      setQueryValues({
        reason: values.reason ?? initialReason,
        nextPath: values.nextPath || nextPath,
        resetToken: values.resetToken ?? initialResetToken,
      });
    },
    [initialReason, nextPath, initialResetToken],
  );

  // Remove eventual token da barra de endereço sem expor em histórico ou logs.
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search.includes("token=")) {
      window.history.replaceState(null, "", "/recover");
    }
  }, []);

  return (
    <div
      data-auth-proposal="emerald-entrance"
      data-auth-static={staticFallback ? "true" : "false"}
      className="relative flex min-h-screen items-center justify-center overflow-x-clip bg-[#121212] px-4 py-8 sm:px-6"
    >
      <Suspense fallback={null}>
        <AuthQuerySync onSync={handleQuerySync} />
      </Suspense>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle 480px at 50% 42%, ${SIGNAL_AMBIENT[signal]}, rgba(28, 30, 33, 0.85) 55%, #121212 100%)`,
          }}
        />
        <div
          className="eb-backdrop-drift absolute -left-24 top-1/4 h-72 w-72 rounded-full opacity-55 blur-2xl"
          style={{ background: "radial-gradient(circle at 35% 35%, #e4b779 0%, #b88245 45%, #3d2410 100%)" }}
        />
        <div
          className="eb-backdrop-drift absolute -right-20 bottom-1/5 h-80 w-80 rounded-full opacity-45 blur-2xl"
          style={{ background: "radial-gradient(circle at 35% 35%, #b88245 0%, #7a4a1e 52%, #1c1e21 100%)" }}
        />
      </div>

      <main className="relative z-10 w-full max-w-[406px]">
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
        >
          <PlayerAuthEngine
            key={queryValues.resetToken ?? "default"}
            initialMode={initialMode}
            initialReason={queryValues.reason}
            nextPath={queryValues.nextPath}
            initialResetToken={queryValues.resetToken}
            staticFallback={staticFallback}
            onSceneSignal={setSignal}
          />
        </motion.div>
      </main>
    </div>
  );
}
