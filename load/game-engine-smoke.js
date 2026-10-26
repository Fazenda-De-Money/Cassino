import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: __ENV.K6_VUS ? parseInt(__ENV.K6_VUS, 10) : 5,
  duration: __ENV.K6_DURATION || '8s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
    http_req_duration: ['p(95)<250'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:8081';
const PLAYER_ID = __ENV.PLAYER_ID || 'player-k6-smoke';

let vuSession = null;

function ensureSession() {
  if (vuSession !== null) {
    return vuSession;
  }
  const res = http.post(
    `${BASE_URL}/v1/sessions`,
    JSON.stringify({ player_id: PLAYER_ID, client_seed: `k6-vu-${__VU}` }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  check(res, { 'create session 201': (r) => r.status === 201 });
  const parsed = res.json();
  vuSession = {
    id: parsed.session.session_id,
    token: parsed.session_token,
  };
  return vuSession;
}

export default function () {
  if (__ITER === 0) {
    const h = http.get(`${BASE_URL}/healthz`);
    check(h, { 'healthz 200': (r) => r.status === 200 });
    const rd = http.get(`${BASE_URL}/readyz`);
    check(rd, { 'readyz 200': (r) => r.status === 200 });
    const md = http.get(`${BASE_URL}/v1/models`);
    check(md, { 'models 200': (r) => r.status === 200 });
  }

  const sess = ensureSession();
  const roundId = `k6-r-${__VU}-${__ITER}`;
  const playRes = http.post(
    `${BASE_URL}/v1/rounds`,
    JSON.stringify({
      round_id: roundId,
      session_id: sess.id,
      player_id: PLAYER_ID,
      model_id: 'coinflip',
      stake: 100,
      bet_params: { choice: 'CARA' },
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        'X-Session-Token': sess.token,
      },
    }
  );
  check(playRes, {
    'play round 200': (r) => r.status === 200,
    'round settled': (r) => r.json('state') === 'SETTLED',
  });
  sleep(0.02);
}
