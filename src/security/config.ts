import { z } from 'zod';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

const ConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(0).max(65535).default(8082),
  ALLOW_NON_LOOPBACK_IN_LAB: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  DB_PATH: z.string().default('./data/core-zero.sqlite'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  LOG_FILE: z.string().optional(),
  CORS_ALLOWLIST: z
    .string()
    .default('http://127.0.0.1:3000,http://localhost:3000')
    .transform((s) =>
      s
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0 && item !== '*')
    ),
  BODY_LIMIT_BYTES: z.coerce.number().int().min(1024).max(1048576).default(65536),
  RATE_LIMIT_MAX: z.coerce.number().int().min(5).max(100000).default(120),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(3600000).default(60000),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(5).max(100000).default(20),
  WEBHOOK_RATE_LIMIT_MAX: z.coerce.number().int().min(10).max(100000).default(300),
  WEBHOOK_TIMESTAMP_TOLERANCE_SEC: z.coerce.number().int().min(10).max(3600).default(300),
  CIRCUIT_BREAKER_THRESHOLD: z.coerce.number().int().min(1).max(100).default(5),
  CIRCUIT_BREAKER_OPEN_MS: z.coerce.number().int().min(100).max(600000).default(15000),
  LEDGER_MODE: z.enum(['financial_core', 'local_unit_only']).optional(),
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

export type LedgerMode = 'financial_core' | 'local_unit_only';

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  host: string;
  port: number;
  allowNonLoopbackInLab: boolean;
  dbPath: string;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  logFile: string | null;
  corsAllowlist: string[];
  bodyLimitBytes: number;
  rateLimitMax: number;
  rateLimitWindowMs: number;
  authRateLimitMax: number;
  webhookRateLimitMax: number;
  webhookTimestampToleranceSec: number;
  circuitBreakerThreshold: number;
  circuitBreakerOpenMs: number;
  ledgerMode: LedgerMode;
  financialCoreBaseUrl: string;
  financialCoreTimeoutMs: number;
  financialCoreMaxRetries: number;
  financialCoreCurrency: string;
  financialCoreApiKey: string | null;
  financialCoreAdminApiKey: string | null;
  financialCoreAllowInsecureLoopbackNoAuth: boolean;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = ConfigSchema.parse(env);
  const ledgerMode: LedgerMode =
    parsed.LEDGER_MODE ?? (parsed.NODE_ENV === 'test' ? 'local_unit_only' : 'financial_core');

  if (!LOOPBACK_HOSTS.has(parsed.HOST) && !parsed.ALLOW_NON_LOOPBACK_IN_LAB) {
    throw new Error(
      `Host '${parsed.HOST}' recusado: ambiente privado CORE_ZERO exige loopback (127.0.0.1/localhost/::1) por padrão.`
    );
  }

  return {
    nodeEnv: parsed.NODE_ENV,
    host: parsed.HOST,
    port: parsed.PORT,
    allowNonLoopbackInLab: parsed.ALLOW_NON_LOOPBACK_IN_LAB,
    dbPath: parsed.DB_PATH,
    logLevel: parsed.LOG_LEVEL,
    logFile: parsed.LOG_FILE?.trim() || null,
    corsAllowlist: parsed.CORS_ALLOWLIST,
    bodyLimitBytes: parsed.BODY_LIMIT_BYTES,
    rateLimitMax: parsed.RATE_LIMIT_MAX,
    rateLimitWindowMs: parsed.RATE_LIMIT_WINDOW_MS,
    authRateLimitMax: parsed.AUTH_RATE_LIMIT_MAX,
    webhookRateLimitMax: parsed.WEBHOOK_RATE_LIMIT_MAX,
    webhookTimestampToleranceSec: parsed.WEBHOOK_TIMESTAMP_TOLERANCE_SEC,
    circuitBreakerThreshold: parsed.CIRCUIT_BREAKER_THRESHOLD,
    circuitBreakerOpenMs: parsed.CIRCUIT_BREAKER_OPEN_MS,
    ledgerMode,
    financialCoreBaseUrl: parsed.FINANCIAL_CORE_BASE_URL,
    financialCoreTimeoutMs: parsed.FINANCIAL_CORE_TIMEOUT_MS,
    financialCoreMaxRetries: parsed.FINANCIAL_CORE_MAX_RETRIES,
    financialCoreCurrency: parsed.FINANCIAL_CORE_CURRENCY,
    financialCoreApiKey: parsed.FINANCIAL_CORE_API_KEY?.trim() || null,
    financialCoreAdminApiKey: parsed.FINANCIAL_CORE_ADMIN_API_KEY?.trim() || null,
    financialCoreAllowInsecureLoopbackNoAuth: parsed.FINANCIAL_CORE_ALLOW_INSECURE_LOOPBACK_NO_AUTH
  };
}
