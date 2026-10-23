import http from 'k6/http';
import crypto from 'k6/crypto';
import { check, sleep } from 'k6';
import { Rate, Counter } from 'k6/metrics';

const BASE_URL = __ENV.CORE_ZERO_BASE_URL || 'http://127.0.0.1:3091';
const WEBHOOK_SECRET = __ENV.CORE_ZERO_WEBHOOK_SECRET_WEBHOOK_TEST || 'sim_only_k6_webhook_secret_2026';

export const server5xxRate = new Rate('server_5xx_rate');
export const duplicateIgnoredCount = new Counter('webhook_duplicate_ignored');
export const invalidRejectedCount = new Counter('webhook_invalid_rejected');

export const options = {
  scenarios: {
    payments_and_rounds: {
      executor: 'ramping-vus',
      startVUs: 2,
      stages: [
        { duration: '5s', target: 10 },
        { duration: '15s', target: 15 },
        { duration: '5s', target: 0 }
      ],
      gracefulRampDown: '3s'
    }
  },
  thresholds: {
    http_req_duration: ['p(95)<250'],
    checks: ['rate>0.99'],
    server_5xx_rate: ['rate==0']
  }
};

function signPayload(rawBody) {
  const ts = Math.floor(Date.now() / 1000);
  const sig = crypto.hmac('sha256', WEBHOOK_SECRET, `${ts}.${rawBody}`, 'hex');
  return `t=${ts},v1=${sig},kid=v1`;
}

export function setup() {
  const email = `k6-load-${Date.now()}@core-zero.local`;
  const password = 'K6LoadTestPassword!2026';

  const regRes = http.post(
    `${BASE_URL}/api/v1/auth/register`,
    JSON.stringify({ email, password }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  check(regRes, { 'setup register 201': (r) => r.status === 201 });

  const loginRes = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ email, password }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  check(loginRes, { 'setup login 200': (r) => r.status === 200 });
  const body = JSON.parse(loginRes.body);
  return { token: body.token };
}

export default function (data) {
  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${data.token}`
  };

  // 1. Health check
  const healthRes = http.get(`${BASE_URL}/health`);
  server5xxRate.add(healthRes.status >= 500);
  check(healthRes, { 'health 200': (r) => r.status === 200 });

  // 2. Criar intent no webhook_test
  const uniq = `${__VU}_${__ITER}_${Date.now()}`;
  const intentRes = http.post(
    `${BASE_URL}/api/v1/payments/intents`,
    JSON.stringify({
      provider: 'webhook_test',
      amountMinor: 1000,
      currency: 'FCT',
      idempotencyKey: `k6_intent_${uniq}`,
      simulationMode: 'manual'
    }),
    { headers: authHeaders }
  );
  server5xxRate.add(intentRes.status >= 500);
  check(intentRes, { 'intent 201': (r) => r.status === 201 });

  if (intentRes.status === 201) {
    const op = JSON.parse(intentRes.body).operation;
    const eventId = `evt_k6_${uniq}`;
    const rawWebhook = JSON.stringify({
      eventId,
      eventType: 'payment.confirmed',
      operationId: op.id,
      providerTxId: op.providerTxId,
      amountMinor: 1000,
      currency: 'FCT',
      occurredAt: new Date().toISOString()
    });
    const sigHeader = signPayload(rawWebhook);

    // 3. Webhook assinado válido (202)
    const whValid = http.post(`${BASE_URL}/api/v1/webhooks/webhook_test`, rawWebhook, {
      headers: {
        'Content-Type': 'application/json',
        'X-CoreZero-Signature': sigHeader,
        'X-Event-Id': eventId
      }
    });
    server5xxRate.add(whValid.status >= 500);
    check(whValid, { 'webhook accepted 202': (r) => r.status === 202 });

    // 4. Webhook duplicado idempotente (200 duplicate_ignored)
    const whDup = http.post(`${BASE_URL}/api/v1/webhooks/webhook_test`, rawWebhook, {
      headers: {
        'Content-Type': 'application/json',
        'X-CoreZero-Signature': sigHeader,
        'X-Event-Id': eventId
      }
    });
    server5xxRate.add(whDup.status >= 500);
    const dupOk = whDup.status === 200;
    if (dupOk) duplicateIgnoredCount.add(1);
    check(whDup, { 'webhook dup 200': () => dupOk });

    // 5. Webhook com assinatura inválida (espera 401 explícito)
    const whInvalid = http.post(`${BASE_URL}/api/v1/webhooks/webhook_test`, rawWebhook, {
      headers: {
        'Content-Type': 'application/json',
        'X-CoreZero-Signature': 't=1700000000,v1=' + '0'.repeat(64) + ',kid=v1',
        'X-Event-Id': `${eventId}_bad`
      },
      responseCallback: http.expectedStatuses(401)
    });
    server5xxRate.add(whInvalid.status >= 500);
    const rejOk = whInvalid.status === 401;
    if (rejOk) invalidRejectedCount.add(1);
    check(whInvalid, { 'webhook invalid rejected 401': () => rejOk });
  }

  // 6. Consultar saldo e tentar rodada quando houver saldo disponível
  const balRes = http.get(`${BASE_URL}/api/v1/ledger/balance`, { headers: authHeaders });
  server5xxRate.add(balRes.status >= 500);
  check(balRes, { 'balance 200': (r) => r.status === 200 });

  if (balRes.status === 200) {
    const bal = JSON.parse(balRes.body);
    if (bal.availableMinor >= 500) {
      const rndRes = http.post(
        `${BASE_URL}/api/v1/rounds/reserve`,
        JSON.stringify({
          stakeMinor: 500,
          clientSeed: `k6_seed_${uniq}`,
          idempotencyKey: `k6_rnd_${uniq}`
        }),
        {
          headers: authHeaders,
          responseCallback: http.expectedStatuses(201, 409)
        }
      );
      server5xxRate.add(rndRes.status >= 500);
      if (rndRes.status === 201) {
        const rnd = JSON.parse(rndRes.body).round;
        const execRes = http.post(`${BASE_URL}/api/v1/rounds/${rnd.id}/execute`, null, {
          headers: authHeaders
        });
        const settleRes = http.post(`${BASE_URL}/api/v1/rounds/${rnd.id}/settle`, null, {
          headers: authHeaders
        });
        server5xxRate.add(execRes.status >= 500 || settleRes.status >= 500);
        check(settleRes, { 'round settled 200': (r) => r.status === 200 });
      }
    }
  }

  const histRes = http.get(`${BASE_URL}/api/v1/ledger/history`, { headers: authHeaders });
  server5xxRate.add(histRes.status >= 500);
  check(histRes, { 'history 200': (r) => r.status === 200 });

  sleep(0.05);
}
