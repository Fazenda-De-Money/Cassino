import "server-only";

export type FinancialCoreCredentialTier = "none" | "client" | "admin";

export interface FinancialCoreConfig {
  baseUrl: string;
  clientApiKey: string;
  adminApiKey: string;
  timeoutMs: number;
  maxRetries: number;
  configError: string | null;
}

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
const DEFAULT_BASE_URL = "http://127.0.0.1:8080";
const DEFAULT_TIMEOUT_MS = 2500;
const DEFAULT_MAX_RETRIES = 1;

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
    return { ok: false, error: "FINANCIAL_CORE_BASE_URL invalida." };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "FINANCIAL_CORE_BASE_URL deve usar HTTP ou HTTPS." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "FINANCIAL_CORE_BASE_URL nao pode embutir credenciais." };
  }
  if (!LOOPBACK_HOSTS.has(parsed.hostname)) {
    return {
      ok: false,
      error: `Host '${parsed.hostname}' bloqueado por protecao anti-SSRF (apenas loopback local permitido).`,
    };
  }
  return { ok: true, url: parsed.origin + parsed.pathname.replace(/\/+$/, "") };
}

export function getFinancialCoreConfig(): FinancialCoreConfig {
  const rawUrl = process.env.FINANCIAL_CORE_BASE_URL || DEFAULT_BASE_URL;
  const checked = validateLoopbackBaseUrl(rawUrl);

  const clientApiKey = (process.env.FINANCIAL_CORE_CLIENT_API_KEY ?? "").trim();
  const adminApiKey = (process.env.FINANCIAL_CORE_ADMIN_API_KEY ?? "").trim();
  const timeoutMs = clampInt(process.env.FINANCIAL_CORE_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, 250, 15000);
  const maxRetries = clampInt(process.env.FINANCIAL_CORE_MAX_RETRIES, DEFAULT_MAX_RETRIES, 0, 3);

  if (!checked.ok) {
    return {
      baseUrl: DEFAULT_BASE_URL,
      clientApiKey,
      adminApiKey,
      timeoutMs,
      maxRetries,
      configError: checked.error,
    };
  }

  return {
    baseUrl: checked.url,
    clientApiKey,
    adminApiKey,
    timeoutMs,
    maxRetries,
    configError: null,
  };
}
