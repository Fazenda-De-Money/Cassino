"use client";

import { useSyncExternalStore } from "react";

export interface MotionCapability {
  reducedMotion: boolean;
  lowPower: boolean;
  staticFallback: boolean;
}

function subscribeReducedMotion(cb: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (typeof mq.addEventListener === "function") {
    mq.addEventListener("change", cb);
    return () => mq.removeEventListener("change", cb);
  }
  return () => {};
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  const forceStatic = new URLSearchParams(window.location.search).get("static") === "1";
  const matches =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;
  return forceStatic || matches;
}

function subscribeNoop(): () => void {
  return () => {};
}

function getLowPowerSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  const forceStatic = new URLSearchParams(window.location.search).get("static") === "1";
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : 8;
  const mem = typeof nav.deviceMemory === "number" ? nav.deviceMemory : 8;
  return forceStatic || cores <= 2 || mem <= 2;
}

/** Detecta prefers-reduced-motion e dispositivos com hardware restrito para fallback estático. */
export function useMotionCapability(): MotionCapability {
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false,
  );
  const lowPower = useSyncExternalStore(subscribeNoop, getLowPowerSnapshot, () => false);

  return {
    reducedMotion,
    lowPower,
    staticFallback: reducedMotion || lowPower,
  };
}
