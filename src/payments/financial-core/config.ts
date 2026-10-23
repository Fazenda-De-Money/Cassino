import { z } from 'zod';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

const FinancialCoreEnvSchema = z.object({
  FINANCIAL_CORE_BASE_URL: z.string().default('http://127.0.0.1:8080'),
  FINANCIAL_CORE_TIMEOUT_MS: z.coerce.number().int().min(100).max(30000).default(2500),
  FINANCIAL_CORE_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  FINANCIAL_CORE_CURRENCY: z.string().min(1).default('FCRED'),
  FINANCIAL_CORE_API_KEY: z.string().optional(),
  FINANCIAL_CORE_ADMIN_API_KEY: z.string().optional(),
  FINANCIAL_CORE_ALLOW_INSECURE_LOOPBACK_NO_AUTH: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true')
});

export interface FinancialCoreConfig {
  baseUrl: string;
  timeoutMs: number;
  maxRetries: number;
  currency: string;
  clientApiKey: string | null;
  adminApiKey: string | null;
  allowInsecureLoopbackNoAuth: boolean;
}

export function assertLoopbackFinancialCoreUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`URL inválida para Financial Core: '${rawUrl}'`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Esquema não permitido para Financial Core: '${parsed.protocol}'`);
  }

  if (parsed.username !== '' || parsed.password !== '') {
    throw new Error('Credenciais embutidas na URL do Financial Core são proibidas');
  }

  if (!LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(
      `Anti-SSRF: Financial Core deve operar estritamente em loopback (recebido '${parsed.hostname}')`
    );
  }

  // Normaliza sem barra final
  return parsed.toString().replace(/\/+$/, '');
}

export function loadFinancialCoreConfig(
  env: NodeJS.ProcessEnv = process.env
): FinancialCoreConfig {
  const parsed = FinancialCoreEnvSchema.parse(env);
  const baseUrl = assertLoopbackFinancialCoreUrl(parsed.FINANCIAL_CORE_BASE_URL);

  return {
    baseUrl,
    timeoutMs: parsed.FINANCIAL_CORE_TIMEOUT_MS,
    maxRetries: parsed.FINANCIAL_CORE_MAX_RETRIES,
    currency: parsed.FINANCIAL_CORE_CURRENCY,
    clientApiKey: parsed.FINANCIAL_CORE_API_KEY?.trim() || null,
    adminApiKey: parsed.FINANCIAL_CORE_ADMIN_API_KEY?.trim() || null,
    allowInsecureLoopbackNoAuth: parsed.FINANCIAL_CORE_ALLOW_INSECURE_LOOPBACK_NO_AUTH
  };
}
