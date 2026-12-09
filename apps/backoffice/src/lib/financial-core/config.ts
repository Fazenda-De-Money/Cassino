import "server-only";

export type FinancialCoreAuthMode = "HS256_JWT" | "API_KEY_FALLBACK" | "NOT_CONFIGURED";

export interface OptionalLoopbackServiceConfig {
  url: string | null;
  configError: string | null;
}

export interface FinancialCoreConfig {
  baseUrl: string;
  tokenSecret: string;
  tokenIssuer: string;
  tokenAudience: string;
  clientApiKey: string;
  adminApiKey: string;
  authMode: FinancialCoreAuthMode;
  timeoutMs: number;
  maxRetries: number;
  configError: string | null;
  playerFrontend: OptionalLoopbackServiceConfig;
  gameEngine: OptionalLoopbackServiceConfig;
  paymentSimulator: OptionalLoopbackServiceConfig;
}

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
const INTERNAL_SERVICE_HOST_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;
const DEFAULT_BASE_URL = "http://127.0.0.1:8080";
const DEFAULT_ISSUER = "core-zero-pam";
const DEFAULT_AUDIENCE = "core-zero-financial-core";
const DEFAULT_TIMEOUT_MS = 2500;
const DEFAULT_MAX_RETRIES = 1;

export function getAllowedInternalHostnames(): Set<string> {
  const allowed = new Set<string>();
  const raw = (process.env.PAM_ALLOWED_INTERNAL_HOSTS ?? "").trim();
  if (!raw) return allowed;
  for (const item of raw.split(",")) {
    const host = item.trim().toLowerCase();
    if (INTERNAL_SERVICE_HOST_RE.test(host)) {
      allowed.add(host);
    }
  }
  return allowed;
}

function clampInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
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
      error: `Host '${parsed.hostname}' bloqueado por proteção anti-SSRF (apenas loopback local permitido).`,
    };
  }
  return { ok: true, url: parsed.origin + parsed.pathname.replace(/\/+$/, "") };
}

function readOptionalServiceUrl(raw: string | undefined): OptionalLoopbackServiceConfig {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { url: null, configError: null };
  const checked = validateLoopbackBaseUrl(trimmed);
  return checked.ok ? { url: checked.url, configError: null } : { url: null, configError: checked.error };
}

export function getFinancialCoreConfig(): FinancialCoreConfig {
  const rawUrl = process.env.FINANCIAL_CORE_BASE_URL || DEFAULT_BASE_URL;
  const checked = validateLoopbackBaseUrl(rawUrl);

  const tokenSecret = (process.env.FINANCIAL_CORE_TOKEN_SECRET ?? "").trim();
  const tokenIssuer = (process.env.FINANCIAL_CORE_TOKEN_ISSUER ?? DEFAULT_ISSUER).trim() || DEFAULT_ISSUER;
  const tokenAudience = (process.env.FINANCIAL_CORE_TOKEN_AUDIENCE ?? DEFAULT_AUDIENCE).trim() || DEFAULT_AUDIENCE;
  const clientApiKey = (process.env.FINANCIAL_CORE_CLIENT_API_KEY ?? "").trim();
  const adminApiKey = (process.env.FINANCIAL_CORE_ADMIN_API_KEY ?? "").trim();
  const timeoutMs = clampInt(process.env.FINANCIAL_CORE_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, 250, 15000);
  const maxRetries = clampInt(process.env.FINANCIAL_CORE_MAX_RETRIES, DEFAULT_MAX_RETRIES, 0, 3);

  const authMode: FinancialCoreAuthMode = tokenSecret
    ? "HS256_JWT"
    : clientApiKey || adminApiKey
      ? "API_KEY_FALLBACK"
      : "NOT_CONFIGURED";

  return {
    baseUrl: checked.ok ? checked.url : DEFAULT_BASE_URL,
    tokenSecret,
    tokenIssuer,
    tokenAudience,
    clientApiKey,
    adminApiKey,
    authMode,
    timeoutMs,
    maxRetries,
    configError: checked.ok ? null : checked.error,
    playerFrontend: readOptionalServiceUrl(process.env.PLAYER_FRONTEND_BASE_URL),
    gameEngine: readOptionalServiceUrl(process.env.GAME_ENGINE_BASE_URL),
    paymentSimulator: readOptionalServiceUrl(process.env.PAYMENT_SIMULATOR_BASE_URL),
  };
}
