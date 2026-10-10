"use client";

import { motion } from "motion/react";
import type { SceneSignal } from "./types";

interface CoreZeroEmblemProps {
  signal: SceneSignal;
  staticFallback: boolean;
  size?: number;
}

export function CoreZeroEmblem({ signal, staticFallback, size = 44 }: CoreZeroEmblemProps) {
  const isError = signal === "error";
  const isLoading = signal === "loading";
  const ringStroke = isError ? "var(--destructive-text)" : "var(--accent-gold)";
  const coreFill = isError ? "var(--destructive)" : "var(--primary)";

  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
      animate={
        staticFallback
          ? undefined
          : isLoading
            ? { rotate: [0, 360] }
            : { scale: signal === "confirmed" ? [1, 1.06, 1] : 1 }
      }
      transition={
        isLoading
          ? { duration: 2.4, repeat: Infinity, ease: "linear" }
          : { duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }
      }
    >
      <motion.polygon
        points="24,3 43,14 43,34 24,45 5,34 5,14"
        stroke={ringStroke}
        strokeWidth="1.75"
        fill="var(--surface)"
        initial={staticFallback ? false : { pathLength: 0.25, opacity: 0.6 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
      />
      <polygon
        points="24,9 37,24 24,39 11,24"
        stroke="var(--primary)"
        strokeWidth="1.5"
        fill="none"
        opacity="0.88"
      />
      <circle cx="24" cy="24" r="4.5" fill={coreFill} />
    </motion.svg>
  );
}
