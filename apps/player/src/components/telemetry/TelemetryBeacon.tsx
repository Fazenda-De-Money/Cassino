"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Telemetria opcional de produto (ADMIN-PLATFORM-01 + consentimento INTEGRATION-03). Só tipo de evento, rota sem query,
 * classe de dispositivo e métricas de desempenho. Nada é enfileirado sem consentimento confirmado pelo servidor
 * (opt-in do titular autenticado; GPC/DNT desligam). Ao mudar o epoch (revogação, troca de conta, logout) a fila e os
 * identificadores pseudônimos são descartados; o servidor também rejeita lotes de epoch antigo.
 */
type Ev = Record<string, unknown> & { type: string };

const queue: Ev[] = [];
let ids: { sessionId: string; visitorId?: string } | null = null;
let lastRoute = "/";
let flushTimer: number | null = null;
let epoch: string | null = null;
let consentCheckedAt = 0;
let inflightConsent: Promise<void> | null = null;

const optedOut = () => {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return n.globalPrivacyControl === true || n.doNotTrack === "1";
};
const device = () => (innerWidth < 768 ? "mobile" : innerWidth < 1100 ? "tablet" : "desktop");

function resetIdentity() {
  queue.length = 0;
  ids = null;
  for (const k of ["cz_tm_sid", "cz_tm_start"]) sessionStorage.removeItem(k);
  localStorage.removeItem("cz_tm_vid");
}

/** Pergunta ao servidor; qualquer falha = desligado. */
export async function refreshAnalyticsConsent(force = false): Promise<void> {
  if (typeof window === "undefined" || optedOut()) return setEpoch(null);
  if (inflightConsent && !force) return inflightConsent;
  if (!force && Date.now() - consentCheckedAt < 30_000) return;
  consentCheckedAt = Date.now();
  const run = (async () => {
    try {
      const r = (await (await fetch("/api/telemetry", { cache: "no-store", credentials: "same-origin" })).json()) as { enabled: boolean; epoch?: string };
      setEpoch(r.enabled && r.epoch ? r.epoch : null);
    } catch {
      setEpoch(null);
    }
  })().finally(() => {
    if (inflightConsent === run) inflightConsent = null;
  });
  inflightConsent = run;
  return run;
}

function setEpoch(next: string | null) {
  if (next === epoch) return;
  resetIdentity();
  epoch = next;
}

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
  if (!epoch) { queue.length = 0; return; }
  const url = `/api/telemetry?e=${encodeURIComponent(epoch)}`;
  while (queue.length) {
    const events = queue.splice(0, 25);
    const body = new Blob([JSON.stringify({ events })], { type: "application/json" });
    if (!navigator.sendBeacon?.(url, body)) void fetch(url, { method: "POST", body, keepalive: true }).catch(() => {});
  }
}

function push(ev: Ev) {
  if (typeof window === "undefined" || optedOut() || !epoch) return;
  const id = identity();
  queue.push({ eventId: crypto.randomUUID(), ...id, route: ev.route ?? lastRoute, device: device(), ...ev });
  if (queue.length >= 25) flush();
  else flushTimer ??= window.setTimeout(flush, 10_000);
}

export function reportNavigationError(kind: "not_found" | "client_error") {
  void refreshAnalyticsConsent().then(() => push({ type: "navigation_error", kind }));
}

export function TelemetryBeacon() {
  const pathname = usePathname() ?? "/";

  useEffect(() => {
    lastRoute = pathname;
    void refreshAnalyticsConsent(pathname.startsWith("/login") || pathname.startsWith("/account")).then(() => {
      push({ type: "page_view", route: pathname });
      if (pathname.startsWith("/demos/")) push({ type: "demo_open", route: pathname, demoRoute: pathname });
    });
  }, [pathname]);

  useEffect(() => {
    // Revogação/concessão na tela de privacidade e logout disparam este evento; aba de volta ao foco também revalida.
    const onChange = () => void refreshAnalyticsConsent(true);
    const onVisible = () => { if (document.visibilityState === "visible") void refreshAnalyticsConsent(); };
    addEventListener("cz:analytics-consent", onChange);
    document.addEventListener("visibilitychange", onVisible);
    return () => { removeEventListener("cz:analytics-consent", onChange); document.removeEventListener("visibilitychange", onVisible); };
  }, []);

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
    let fcp = 0;
    observe("paint", (e) => { if (e.name === "first-contentful-paint") fcp = e.startTime; });
    observe("resource", (e) => {
      const r = e as PerformanceResourceTiming & { responseStatus?: number };
      const url = new URL(r.name, location.href);
      if (url.origin === location.origin && url.pathname.startsWith("/api/") && url.pathname !== "/api/telemetry" && (r.responseStatus ?? 0) >= 400) {
        push({ type: "http_error", endpoint: url.pathname, status: r.responseStatus });
      }
    });
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;

    let reported = false;
    const onHide = () => {
      if (document.visibilityState !== "hidden" || reported) return flush();
      reported = true;
      if (nav) push({ type: "performance_sample", metric: "TTFB", value: Math.round(nav.responseStart) });
      if (fcp) push({ type: "performance_sample", metric: "FCP", value: Math.round(fcp) });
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
