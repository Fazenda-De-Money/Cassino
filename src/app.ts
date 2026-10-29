import { randomUUID } from 'node:crypto';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { AuthService } from './core/auth.js';
import { LedgerService } from './core/ledger.js';
import { RoundsService } from './core/rounds.js';
import { openDatabase, type SqliteDatabase } from './db/client.js';
import { HttpFinancialCoreAdapter } from './payments/financial-core/adapter.js';
import { loadFinancialCoreConfig } from './payments/financial-core/config.js';
import type { FinancialCoreClient } from './payments/financial-core/contracts.js';
import { MockPaymentProvider } from './payments/providers/mock-provider.js';
import { SyntheticBankProvider } from './payments/providers/synthetic-bank-provider.js';
import { WebhookTestProvider } from './payments/providers/webhook-test-provider.js';
import { ReconciliationService } from './payments/reconciliation.js';
import { PaymentService } from './payments/service.js';
import { RiskEngine } from './risk/engine.js';
import { registerAdminRoutes } from './routes/admin.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerLedgerAndRoundRoutes } from './routes/ledger-rounds.js';
import { registerPaymentRoutes } from './routes/payments.js';
import { registerRiskRoutes } from './routes/risk.js';
import { registerWebhookRoutes } from './routes/webhooks.js';
import { loadConfig, type AppConfig } from './security/config.js';
import { StructuredLogger } from './security/logger.js';
import {
  buildReadinessSnapshot,
  RuntimeMetricsTracker
} from './security/runtime-metrics.js';
import { containsPrototypePollutionKey, hasUnsafeObjectKeys } from './security/sanitize.js';
import { SecretsManager, type SecretScope } from './security/secrets.js';
import { WebhookProcessor } from './webhooks/processor.js';
import { WebhookWorker } from './webhooks/worker.js';

export interface CoreZeroContext {
  app: FastifyInstance;
  config: AppConfig;
  db: SqliteDatabase;
  secrets: SecretsManager;
  logger: StructuredLogger;
  risk: RiskEngine;
  auth: AuthService;
  ledger: LedgerService;
  rounds: RoundsService;
  mockProvider: MockPaymentProvider;
  syntheticBankProvider: SyntheticBankProvider;
  webhookTestProvider: WebhookTestProvider;
  financialCoreClient: FinancialCoreClient | null;
  payments: PaymentService;
  webhookProcessor: WebhookProcessor;
  webhookWorker: WebhookWorker;
  reconciliation: ReconciliationService;
  close: () => Promise<void>;
}

export async function buildApp(options?: {
  config?: AppConfig;
  dbPath?: string;
  logSink?: (line: string) => void;
  secretOverrides?: Partial<Record<SecretScope, string>>;
  financialCoreClient?: FinancialCoreClient | null;
}): Promise<CoreZeroContext> {
  const config = options?.config ?? loadConfig();
  const db = openDatabase(options?.dbPath ?? config.dbPath);
  const secrets = new SecretsManager({ db, overrides: options?.secretOverrides });
  const logger = new StructuredLogger({ level: config.logLevel, sink: options?.logSink });
  const metrics = new RuntimeMetricsTracker();

  const risk = new RiskEngine(db);
  const auth = new AuthService(db, secrets, {
    onFailedLogin: ({ userId, email, ip, failedCount }) => {
      risk.recordEvent({
        userId: userId ?? null,
        ip,
        ruleCode: 'MULTIPLE_AUTH_FAILURES',
        explanation: `Falha de autenticação (${failedCount}x) para '${email}'.`,
        evidence: { email, failedCount }
      });
    },
    onAbnormalSessionChange: ({ userId, sessionId, ip, previousIp, userAgent, previousUserAgent }) => {
      risk.recordEvent({
        userId,
        sessionId,
        ip,
        ruleCode: 'ABNORMAL_SESSION_CHANGE',
        explanation: `Alteração simultânea de IP (${previousIp} -> ${ip}) e User-Agent na sessão.`,
        evidence: { previousIp, ip, previousUserAgent, userAgent }
      });
    },
    onRevokedTokenUse: ({ userId, sessionId, ip }) => {
      risk.recordEvent({
        userId,
        sessionId,
        ip,
        ruleCode: 'ABNORMAL_TOKEN_USAGE',
        explanation: 'Apresentação de token de sessão previamente revogado.',
        evidence: { sessionId, ip }
      });
    }
  });

  const ledger = new LedgerService(db);
  const rounds = new RoundsService(db, ledger);

  const mockProvider = new MockPaymentProvider();
  const syntheticBankProvider = new SyntheticBankProvider();
  const webhookTestProvider = new WebhookTestProvider(secrets);

  const financialCoreClient: FinancialCoreClient | null =
    options?.financialCoreClient !== undefined
      ? options.financialCoreClient
      : config.ledgerMode === 'financial_core'
        ? new HttpFinancialCoreAdapter(
            loadFinancialCoreConfig({
              FINANCIAL_CORE_BASE_URL: config.financialCoreBaseUrl,
              FINANCIAL_CORE_TIMEOUT_MS: String(config.financialCoreTimeoutMs),
              FINANCIAL_CORE_MAX_RETRIES: String(config.financialCoreMaxRetries),
              FINANCIAL_CORE_CURRENCY: config.financialCoreCurrency,
              FINANCIAL_CORE_API_KEY: config.financialCoreApiKey ?? undefined,
              FINANCIAL_CORE_ADMIN_API_KEY: config.financialCoreAdminApiKey ?? undefined,
              FINANCIAL_CORE_ALLOW_INSECURE_LOOPBACK_NO_AUTH: String(
                config.financialCoreAllowInsecureLoopbackNoAuth
              )
            })
          )
        : null;

  const payments = new PaymentService(
    db,
    ledger,
    risk,
    [mockProvider, syntheticBankProvider, webhookTestProvider],
    {
      ledgerMode: config.ledgerMode,
      financialCoreClient,
      financialCoreCurrency: config.financialCoreCurrency,
      cbConfig: {
        failureThreshold: config.circuitBreakerThreshold,
        openDurationMs: config.circuitBreakerOpenMs,
        halfOpenSuccessThreshold: 1
      }
    }
  );

  const webhookProcessor = new WebhookProcessor(
    db,
    secrets,
    risk,
    logger,
    config.webhookTimestampToleranceSec
  );
  const webhookWorker = new WebhookWorker(db, payments, risk, logger);
  const reconciliation = new ReconciliationService(db, payments, risk);

  const app = Fastify({
    logger: false,
    bodyLimit: config.bodyLimitBytes,
    genReqId: () => `req_${randomUUID()}`,
    trustProxy: false
  });

  // Parser JSON customizado preservando rawBody e bloqueando prototype pollution
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser(
    'application/json',
    { parseAs: 'buffer' },
    (request, body, done) => {
      const rawBuf = Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8');
      request.rawBody = rawBuf;
      if (rawBuf.length === 0) {
        done(null, {});
        return;
      }
      const rawText = rawBuf.toString('utf8');
      if (containsPrototypePollutionKey(rawText)) {
        const err = new Error('Chave proibida no JSON') as Error & { statusCode: number; code: string };
        err.statusCode = 400;
        err.code = 'PROTOTYPE_POLLUTION_BLOCKED';
        done(err);
        return;
      }
      try {
        const parsed = JSON.parse(rawText) as unknown;
        if (hasUnsafeObjectKeys(parsed)) {
          const err = new Error('Chave insegura detectada no objeto JSON') as Error & {
            statusCode: number;
            code: string;
          };
          err.statusCode = 400;
          err.code = 'PROTOTYPE_POLLUTION_BLOCKED';
          done(err);
          return;
        }
        done(null, parsed);
      } catch {
        const err = new Error('JSON inválido') as Error & { statusCode: number; code: string };
        err.statusCode = 400;
        err.code = 'INVALID_JSON';
        done(err);
      }
    }
  );

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"]
      }
    },
    hsts: false
  });

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin) {
        cb(null, false);
        return;
      }
      if (config.corsAllowlist.includes(origin)) {
        cb(null, true);
        return;
      }
      cb(new Error('CORS_ORIGIN_DENIED'), false);
    },
    methods: ['GET', 'POST'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-CoreZero-Signature',
      'X-Event-Id',
      'X-Admin-StepUp',
      'X-Device-Fingerprint'
    ],
    credentials: false
  });

  await app.register(rateLimit, {
    global: true,
    max: config.rateLimitMax,
    timeWindow: config.rateLimitWindowMs,
    onExceeded: (request) => {
      risk.recordEvent({
        userId: request.sessionCtx?.user.id ?? null,
        sessionId: request.sessionCtx?.sessionId ?? null,
        ip: request.ip,
        ruleCode: 'EXCESSIVE_REQUESTS',
        explanation: `Limite de taxa excedido em ${request.method} ${request.url}.`,
        evidence: { method: request.method, url: request.url, ip: request.ip }
      });
    }
  });

  app.addHook('onSend', async (_request, reply, payload) => {
    reply.header('Cache-Control', 'no-store');
    reply.header('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
    reply.header('X-CoreZero-Environment', 'private-simulation-only');
    return payload;
  });

  app.addHook('onResponse', async (request, reply) => {
    const endpoint = request.url.split('?')[0] ?? request.url;
    metrics.recordHttpRequest(endpoint, reply.statusCode, Math.round(reply.elapsedTime));
    logger.info('http.request', {
      'request.id': request.id,
      'http.method': request.method,
      endpoint,
      'http.status_code': reply.statusCode,
      'duration_ms': Math.round(reply.elapsedTime),
      'user.id': request.sessionCtx?.user.id ?? null,
      'result.success': reply.statusCode < 400
    });
  });

  app.setErrorHandler((error, request, reply) => {
    const err = error as { statusCode?: number; code?: string; message?: string };
    if (err.code === 'PROTOTYPE_POLLUTION_BLOCKED') {
      risk.recordEvent({
        userId: request.sessionCtx?.user.id ?? null,
        ip: request.ip,
        ruleCode: 'API_EXPLOIT_ATTEMPT',
        explanation: 'Tentativa de prototype pollution bloqueada na fronteira JSON.',
        evidence: { method: request.method, url: request.url }
      });
    }
    if (err.message === 'CORS_ORIGIN_DENIED') {
      return reply.code(403).send({ error: 'CORS_DENIED', message: 'Origem não autorizada' });
    }
    const status = err.statusCode ?? 500;
    return reply.code(status).send({
      error: err.code ?? (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'),
      message: status >= 500 ? 'Erro interno controlado' : (err.message ?? 'Erro na requisição')
    });
  });

  app.get('/health', async () => {
    return {
      status: 'ok',
      service: 'core-zero-payments',
      mission: '06d-payments-risk-security',
      simulationOnly: true,
      realMoneyActive: false,
      bindHost: config.host,
      bindPort: config.port,
      ledgerMode: config.ledgerMode
    };
  });

  app.get('/ready', async (_request, reply) => {
    const readiness = await buildReadinessSnapshot({
      db,
      config,
      worker: webhookWorker,
      financialCoreClient
    });
    return reply.code(readiness.status === 'ready' ? 200 : 503).send(readiness);
  });

  registerAuthRoutes(app, { auth, risk, config });
  registerPaymentRoutes(app, { auth, payments, risk });
  registerWebhookRoutes(app, { processor: webhookProcessor, config });
  registerLedgerAndRoundRoutes(app, { auth, ledger, rounds });
  registerRiskRoutes(app, { auth, risk, secrets });
  registerAdminRoutes(app, {
    db,
    auth,
    risk,
    secrets,
    reconciliation,
    worker: webhookWorker,
    config,
    financialCoreClient,
    metrics
  });

  return {
    app,
    config,
    db,
    secrets,
    logger,
    risk,
    auth,
    ledger,
    rounds,
    mockProvider,
    syntheticBankProvider,
    webhookTestProvider,
    financialCoreClient,
    payments,
    webhookProcessor,
    webhookWorker,
    reconciliation,
    close: async () => {
      await webhookWorker.stopAsync();
      await app.close();
      db.close();
    }
  };
}
