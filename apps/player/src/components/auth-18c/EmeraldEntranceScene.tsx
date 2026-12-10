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
      className="relative flex min-h-screen items-center justify-center overflow-x-clip bg-[#0b1411] px-4 py-8 sm:px-6"
    >
      <Suspense fallback={null}>
        <AuthQuerySync onSync={handleQuerySync} />
      </Suspense>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <picture>
          <source media="(min-width: 640px)" srcSet="/art/auth-18c/backdrops/portal-emerald-gold.webp" />
          <img
            src="/art/auth-18c/backdrops/portal-emerald-gold-mobile.webp"
            alt=""
            width={720}
            height={1280}
            loading="eager"
            decoding="sync"
            fetchPriority="high"
            className="eb-backdrop-drift h-full w-full object-cover object-center"
          />
        </picture>
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle 460px at 50% 48%, ${SIGNAL_AMBIENT[signal]}, rgba(6, 13, 10, 0.42) 66%, rgba(6, 13, 10, 0.72) 100%)`,
          }}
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
