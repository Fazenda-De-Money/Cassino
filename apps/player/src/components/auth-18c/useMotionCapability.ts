"use client";

import { useEffect, useState } from "react";

export interface MotionCapability {
  reducedMotion: boolean;
  lowPower: boolean;
  staticFallback: boolean;
}

/** Detecta prefers-reduced-motion e dispositivos com hardware restrito para fallback estático. */
export function useMotionCapability(): MotionCapability {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [lowPower, setLowPower] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const params = new URLSearchParams(window.location.search);
    const forceStatic = params.get("static") === "1";

    const updateMq = () => setReducedMotion(forceStatic || mq.matches);
    updateMq();

    const nav = navigator as Navigator & { deviceMemory?: number };
    const cores = typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : 8;
    const mem = typeof nav.deviceMemory === "number" ? nav.deviceMemory : 8;
    setLowPower(forceStatic || cores <= 2 || mem <= 2);

    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", updateMq);
      return () => mq.removeEventListener("change", updateMq);
    }
    return undefined;
  }, []);

  return {
    reducedMotion,
    lowPower,
    staticFallback: reducedMotion || lowPower,
  };
}
