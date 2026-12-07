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

  if (layout === "compact") {
    return (
      <div className="flex items-center gap-3">
        <motion.img
          src="/art/auth-18c/brand/esmeralda-bet-emblem.webp"
          alt="Emblema Esmeralda Bet"
          width={48}
          height={48}
          className={`h-12 w-12 shrink-0 object-contain ${staticFallback ? "" : "auth18-emblem-pulse"}`}
          animate={
            staticFallback
              ? undefined
              : isLoading
                ? { rotate: [0, 360] }
                : isError
                  ? { scale: [1, 0.95, 1] }
                  : undefined
          }
          transition={isLoading ? { duration: 2.2, repeat: Infinity, ease: "linear" } : { duration: 0.25 }}
        />
        <img
          src="/art/auth-18c/brand/esmeralda-bet-logo.webp"
          alt="Esmeralda Bet"
          width={180}
          height={54}
          className="h-9 w-auto object-contain"
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <motion.img
        src="/art/auth-18c/brand/esmeralda-bet-emblem.webp"
        alt=""
        width={64}
        height={64}
        className={`h-14 w-14 object-contain sm:h-16 sm:w-16 ${staticFallback ? "" : "auth18-emblem-pulse"}`}
        animate={
          staticFallback
            ? undefined
            : isLoading
              ? { rotate: [0, 360] }
              : isError
                ? { scale: [1, 0.94, 1] }
                : { scale: signal === "confirmed" ? [1, 1.07, 1] : 1 }
        }
        transition={
          isLoading
            ? { duration: 2.2, repeat: Infinity, ease: "linear" }
            : { duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }
        }
      />
      <img
        src="/art/auth-18c/brand/esmeralda-bet-logo.webp"
        alt="Esmeralda Bet"
        width={220}
        height={66}
        className="h-10 w-auto object-contain sm:h-11"
      />
    </div>
  );
}
