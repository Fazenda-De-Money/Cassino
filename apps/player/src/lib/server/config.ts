import "server-only";
import crypto from "node:crypto";

export interface OptionalLoopbackServiceConfig {
  url: string | null;
  configError: string | null;
}

export interface PlayerServerConfig {
  pamBaseUrl: string;
  pamConfigError: string | null;
  pamInternalBffSecret: string | null;
  financialCoreBaseUrl: string;
  financialCoreConfigError: string | null;
  gameEngine: OptionalLoopbackServiceConfig;
  simReport: OptionalLoopbackServiceConfig;
  paymentSimulator: OptionalLoopbackServiceConfig;
  timeoutMs: number;
  maxRetries: number;
}

const LOOPBACK_HOSTS = new Set([
  "127.0.0.1",
  "localhost",
  "player.localhost",
  "admin.localhost",
  "::1",
  "[::1]",
]);
const DEFAULT_PAM_URL = "http://127.0.0.1:3310";
const DEFAULT_FC_URL = "http://127.0.0.1:8080";
const DEFAULT_TIMEOUT_MS = 2500;
const DEFAULT_MAX_RETRIES = 1;
const TEST_EPHEMERAL_KEY_SLOT = "__czPlayerTestBffSecret";

export function resolvePlayerInternalBffSecret(): string | null {
  const configured = (process.env.PAM_INTERNAL_BFF_SECRET ?? "").trim();
  if (configured.length >= 16) return configured;
  if (process.env.NODE_ENV === "test") {
    const g = globalThis as Record<string, unknown>;
    if (typeof g[TEST_EPHEMERAL_KEY_SLOT] !== "string") {
      g[TEST_EPHEMERAL_KEY_SLOT] = crypto.randomBytes(32).toString("hex");
    }
    return g[TEST_EPHEMERAL_KEY_SLOT] as string;
  }
  return null;
}

function clampInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

const INTERNAL_SERVICE_HOST_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;

export function getAllowedInternalHostnames(): Set<string> {
  const allowed = new Set<string>();
  const raw = (process.env.PLAYER_ALLOWED_INTERNAL_HOSTS ?? "").trim();
  if (!raw) return allowed;
  for (const item of raw.split(",")) {
    const host = item.trim().toLowerCase();
    if (INTERNAL_SERVICE_HOST_RE.test(host)) {
      allowed.add(host);
    }
  }
  return allowed;
}

export function validateLoopbackBaseUrl(rawUrl: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "URL de serviço local inválida." };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "URL de serviço local deve usar HTTP ou HTTPS." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "URL de serviço local não pode embutir credenciais." };
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!LOOPBACK_HOSTS.has(hostname) && !getAllowedInternalHostnames().has(hostname)) {
    return {
      ok: false,
      error: `Host '${parsed.hostname}' bloqueado por proteção anti-SSRF (somente loopback local permitido).`,
    };
  }
  return { ok: true, url: parsed.origin + parsed.pathname.replace(/\/+$/, "") };
}

function readOptionalUrl(raw: string | undefined): OptionalLoopbackServiceConfig {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { url: null, configError: null };
  const checked = validateLoopbackBaseUrl(trimmed);
  return checked.ok ? { url: checked.url, configError: null } : { url: null, configError: checked.error };
}

export function getPlayerServerConfig(): PlayerServerConfig {
  const pamChecked = validateLoopbackBaseUrl(process.env.PAM_BASE_URL || DEFAULT_PAM_URL);
  const fcChecked = validateLoopbackBaseUrl(process.env.FINANCIAL_CORE_BASE_URL || DEFAULT_FC_URL);

  return {
    pamBaseUrl: pamChecked.ok ? pamChecked.url : DEFAULT_PAM_URL,
    pamConfigError: pamChecked.ok ? null : pamChecked.error,
    pamInternalBffSecret: resolvePlayerInternalBffSecret(),
    financialCoreBaseUrl: fcChecked.ok ? fcChecked.url : DEFAULT_FC_URL,
    financialCoreConfigError: fcChecked.ok ? null : fcChecked.error,
    gameEngine: readOptionalUrl(process.env.GAME_ENGINE_BASE_URL),
    simReport: readOptionalUrl(process.env.SIM_REPORT_BASE_URL),
    paymentSimulator: readOptionalUrl(process.env.PAYMENT_SIMULATOR_BASE_URL),
    timeoutMs: clampInt(process.env.PLAYER_REQUEST_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, 250, 15000),
    maxRetries: clampInt(process.env.PLAYER_MAX_RETRIES, DEFAULT_MAX_RETRIES, 0, 3),
  };
}
