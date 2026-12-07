"use client";

import { motion } from "motion/react";
import type { SceneSignal } from "./types";

interface CoreZeroEmblemProps {
  signal: SceneSignal;
  staticFallback: boolean;
  subtitle?: string;
}

export function CoreZeroEmblem({ signal, staticFallback, subtitle }: CoreZeroEmblemProps) {
  const isError = signal === "error";
  const isLoading = signal === "loading";

  return (
    <div className="flex flex-col items-center text-center">
      <motion.img
        src="/art/auth-18c/brand/esmeralda-bet-emblem.webp"
        alt="Esmeralda Bet"
        width={68}
        height={68}
        className={`h-16 w-16 object-contain ${staticFallback ? "" : "auth18-emblem-pulse"}`}
        animate={
          staticFallback
            ? undefined
            : isLoading
              ? { rotate: [0, 360] }
              : isError
                ? { scale: [1, 0.94, 1] }
                : { scale: signal === "confirmed" ? [1, 1.06, 1] : 1 }
        }
        transition={
          isLoading
            ? { duration: 2.2, repeat: Infinity, ease: "linear" }
            : { duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }
        }
      />
      <p className="mt-2 text-lg font-bold tracking-[0.14em] text-[#f5f7f4]">ESMERALDA</p>
      <div className="mt-0.5 flex items-center gap-2">
        <span aria-hidden="true" className="eb-gold-bar-left" />
        <span className="text-xs font-bold tracking-[0.26em] text-[#d9b56a]">BET</span>
        <span aria-hidden="true" className="eb-gold-bar-right" />
      </div>
      {subtitle ? <p className="mt-1.5 text-xs font-medium text-[#d9b56a]">{subtitle}</p> : null}
    </div>
  );
}
