import http from 'k6/http';
import crypto from 'k6/crypto';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

const BASE_URL = __ENV.CORE_ZERO_BASE_URL || 'http://127.0.0.1:3092';
const WEBHOOK_SECRET = __ENV.CORE_ZERO_WEBHOOK_SECRET_WEBHOOK_TEST || 'sim_only_k6_prog_secret_2026';

export const server5xxRate = new Rate('server_5xx_rate');
export const webhookAcceptLatency = new Trend('webhook_accept_duration', true);
export const intentCreateLatency = new Trend('intent_create_duration', true);
export const webhooksAcceptedCount = new Counter('webhooks_accepted_total');

export const options = {
  scenarios: {
    progressive_payments_webhooks: {
      executor: 'ramping-vus',
      startVUs: 2,
      stages: [
        { duration: '6s', target: 5 },
        { duration: '8s', target: 15 },
        { duration: '8s', target: 30 },
        { duration: '4s', target: 0 }
      ],
      gracefulRampDown: '3s'
    }
  },
  thresholds: {
    http_req_duration: ['p(95)<300'],
    webhook_accept_duration: ['p(95)<150'],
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
  const email = `k6-prog-${Date.now()}@core-zero.local`;
  const password = 'K6ProgPassword!2026';

  http.post(`${BASE_URL}/api/v1/auth/register`, JSON.stringify({ email, password }), {
    headers: { 'Content-Type': 'application/json' }
  });

  const loginRes = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ email, password }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  const body = JSON.parse(loginRes.body);
  return { token: body.token };
}

export default function (data) {
  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${data.token}`
  };

  const uniq = `${__VU}_${__ITER}_${Date.now()}`;
  const intentRes = http.post(
    `${BASE_URL}/api/v1/payments/intents`,
    JSON.stringify({
      provider: 'webhook_test',
      amountMinor: 1000,
      currency: 'FCT',
      idempotencyKey: `k6_prog_${uniq}`,
      simulationMode: 'delayed_confirm'
    }),
    { headers: authHeaders }
  );
  intentCreateLatency.add(intentRes.timings.duration);
  server5xxRate.add(intentRes.status >= 500);
  check(intentRes, { 'intent 201': (r) => r.status === 201 });

  if (intentRes.status === 201) {
    const op = JSON.parse(intentRes.body).operation;
    const eventId = `evt_prog_${uniq}`;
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

    const whValid = http.post(`${BASE_URL}/api/v1/webhooks/webhook_test`, rawWebhook, {
      headers: {
        'Content-Type': 'application/json',
        'X-CoreZero-Signature': sigHeader,
        'X-Event-Id': eventId
      }
    });
    webhookAcceptLatency.add(whValid.timings.duration);
    server5xxRate.add(whValid.status >= 500);
    if (whValid.status === 202) {
      webhooksAcceptedCount.add(1);
    }
    check(whValid, { 'webhook accepted 202': (r) => r.status === 202 });
  }

  sleep(0.02);
}
