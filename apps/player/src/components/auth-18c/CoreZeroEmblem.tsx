"use client";

import { motion } from "motion/react";
import type { SceneSignal } from "./types";

interface CoreZeroEmblemProps {
  signal: SceneSignal;
  staticFallback: boolean;
  layout?: "stacked" | "compact";
}

export function CoreZeroEmblem({ signal, staticFallback, layout = "stacked" }: CoreZeroEmblemProps) {
  const isError = signal === "error";
  const isLoading = signal === "loading";

  return (
    <motion.div
      className={layout === "compact" ? "flex items-center" : "flex flex-col items-center text-center"}
      animate={
        staticFallback
          ? undefined
          : isLoading
            ? { opacity: [0.82, 1, 0.82], scale: [0.99, 1.02, 0.99] }
            : isError
              ? { scale: [1, 0.96, 1] }
              : { scale: signal === "confirmed" ? [1, 1.04, 1] : 1 }
      }
      transition={
        isLoading
          ? { duration: 1.3, repeat: Infinity, ease: "easeInOut" }
          : { duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }
      }
    >
      <img
        src="/art/auth-18c/brand/esmeralda-bet-logo.webp"
        alt="Esmeralda Bet"
        width={260}
        height={78}
        className={`w-auto object-contain ${layout === "compact" ? "h-10" : "h-12 sm:h-14"} ${staticFallback ? "" : "auth18-emblem-pulse"}`}
      />
    </motion.div>
  );
}
