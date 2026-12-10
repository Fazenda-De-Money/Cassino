"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Telemetria agregada mínima (ADMIN-PLATFORM-01). Só tipo de evento, rota sem query, classe de dispositivo e métricas
 * de desempenho. Sem cookies, formulários, textos, IDs de conta ou fingerprinting. GPC/DNT desligam tudo.
 */
type Ev = Record<string, unknown> & { type: string };

const queue: Ev[] = [];
let ids: { sessionId: string; visitorId?: string } | null = null;
let lastRoute = "/";
let flushTimer: number | null = null;

const optedOut = () => {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return n.globalPrivacyControl === true || n.doNotTrack === "1";
};
const device = () => (innerWidth < 768 ? "mobile" : innerWidth < 1100 ? "tablet" : "desktop");

function identity() {
  if (ids) return ids;
  let sessionId = sessionStorage.getItem("cz_tm_sid");
  const fresh = !sessionId;
  if (!sessionId) {
    sessionId = crypto.randomUUID();
    sessionStorage.setItem("cz_tm_sid", sessionId);
    sessionStorage.setItem("cz_tm_start", String(Date.now()));
  }
  let visitorId = localStorage.getItem("cz_tm_vid") ?? undefined;
  if (!visitorId) {
    visitorId = crypto.randomUUID();
    localStorage.setItem("cz_tm_vid", visitorId);
  }
  ids = { sessionId, visitorId };
  if (fresh) push({ type: "session_start" });
  return ids;
}

function flush() {
  if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
  while (queue.length) {
    const events = queue.splice(0, 25);
    const body = new Blob([JSON.stringify({ events })], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/telemetry", body)) void fetch("/api/telemetry", { method: "POST", body, keepalive: true }).catch(() => {});
  }
}

function push(ev: Ev) {
  if (typeof window === "undefined" || optedOut()) return;
  const id = identity();
  queue.push({ eventId: crypto.randomUUID(), ...id, route: ev.route ?? lastRoute, device: device(), ...ev });
  if (queue.length >= 25) flush();
  else flushTimer ??= window.setTimeout(flush, 10_000);
}

export function reportNavigationError(kind: "not_found" | "client_error") {
  push({ type: "navigation_error", kind });
}

export function TelemetryBeacon() {
  const pathname = usePathname() ?? "/";

  useEffect(() => {
    lastRoute = pathname;
    push({ type: "page_view", route: pathname });
    if (pathname.startsWith("/demos/")) push({ type: "demo_open", route: pathname, demoRoute: pathname });
  }, [pathname]);

  useEffect(() => {
    if (optedOut()) return;
    const observers: PerformanceObserver[] = [];
    const observe = (type: string, cb: (e: PerformanceEntry) => void, opts: Record<string, unknown> = {}) => {
      try {
        const o = new PerformanceObserver((list) => list.getEntries().forEach(cb));
        o.observe({ type, buffered: true, ...opts } as PerformanceObserverInit);
        observers.push(o);
      } catch { /* tipo não suportado pelo navegador */ }
    };
    let lcp = 0;
    let cls = 0;
    let inp = 0;
    observe("largest-contentful-paint", (e) => { lcp = e.startTime; });
    observe("layout-shift", (e) => { const s = e as PerformanceEntry & { value: number; hadRecentInput: boolean }; if (!s.hadRecentInput) cls += s.value; });
    observe("event", (e) => { inp = Math.max(inp, e.duration); }, { durationThreshold: 40 });
    observe("paint", (e) => { if (e.name === "first-contentful-paint") push({ type: "performance_sample", metric: "FCP", value: Math.round(e.startTime) }); });
    observe("resource", (e) => {
      const r = e as PerformanceResourceTiming & { responseStatus?: number };
      const url = new URL(r.name, location.href);
      if (url.origin === location.origin && url.pathname.startsWith("/api/") && url.pathname !== "/api/telemetry" && (r.responseStatus ?? 0) >= 400) {
        push({ type: "http_error", endpoint: url.pathname, status: r.responseStatus });
      }
    });
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (nav) push({ type: "performance_sample", metric: "TTFB", value: Math.round(nav.responseStart) });

    let reported = false;
    const onHide = () => {
      if (document.visibilityState !== "hidden" || reported) return flush();
      reported = true;
      if (lcp) push({ type: "performance_sample", metric: "LCP", value: Math.round(lcp) });
      push({ type: "performance_sample", metric: "CLS", value: Math.round(cls * 1000) / 1000 });
      if (inp) push({ type: "performance_sample", metric: "INP", value: Math.round(inp) });
      const start = Number(sessionStorage.getItem("cz_tm_start") ?? Date.now());
      push({ type: "session_end", durationSec: Math.min(86_400, Math.max(0, Math.round((Date.now() - start) / 1000))) });
      flush();
    };
    document.addEventListener("visibilitychange", onHide);
    addEventListener("pagehide", onHide);
    return () => {
      observers.forEach((o) => o.disconnect());
      document.removeEventListener("visibilitychange", onHide);
      removeEventListener("pagehide", onHide);
    };
  }, []);

  return null;
}
