const API_AMOUNT_MULTIPLIER = 1_000_000;
const ALLOWED_GAMES = new Set([
  '0_0_lines',
  '0_0_ways',
  '0_0_cluster',
  '0_0_scatter',
  '0_0_expwilds',
  '0_0_lines_feature_match',
  'fifty_fifty',
]);

const sessions = new Map();

function getSession(sessionKey) {
  if (!sessions.has(sessionKey)) {
    sessions.set(sessionKey, {
      balanceAmount: 10_000 * API_AMOUNT_MULTIPLIER,
      currency: 'USD',
      seedCounter: 1,
      lastRound: null,
    });
  }
  return sessions.get(sessionKey);
}

function parseRgsPath(pathname) {
  const rest = pathname.slice('/api/stake-rgs'.length);
  const parts = rest.split('/').filter(Boolean);
  if (parts.length > 0 && ALLOWED_GAMES.has(parts[0])) {
    return {
      mathGame: parts[0],
      sub: `/${parts.slice(1).join('/')}`,
    };
  }
  return {
    mathGame: 'fifty_fifty',
    sub: rest || '/',
  };
}

function betModesForGame(mathGame) {
  if (mathGame === 'fifty_fifty') {
    return { BASE: { cost: 1.0 } };
  }
  if (mathGame === '0_0_expwilds') {
    return {
      BASE: { cost: 1.0 },
      BONUS: { cost: 200.0 },
      SUPERSPIN: { cost: 25.0 },
    };
  }
  return {
    BASE: { cost: 1.0 },
    BONUS: { cost: 100.0 },
  };
}

export async function handleStakeRgs(req, res, url, readJsonBody, sendJson, runMathSdk) {
  const { mathGame, sub } = parseRgsPath(url.pathname);
  const body = req.method === 'POST' ? await readJsonBody(req) : {};
  const sessionID = body.sessionID || `lab-${mathGame}`;
  const sess = getSession(`${mathGame}:${sessionID}`);

  if (sub === '/wallet/authenticate') {
    return sendJson(res, 200, {
      balance: { amount: sess.balanceAmount, currency: sess.currency },
      config: {
        gameID: mathGame,
        minBet: 100_000,
        maxBet: 100_000_000,
        stepBet: 100_000,
        defaultBetLevel: 1_000_000,
        betLevels: [100_000, 500_000, 1_000_000, 2_000_000, 5_000_000, 10_000_000],
        betModes: betModesForGame(mathGame),
        jurisdiction: {
          socialCasino: false,
          disabledFullscreen: false,
          disabledTurbo: false,
          disabledSuperTurbo: false,
          disabledAutoplay: false,
          disabledSlamstop: false,
          disabledSpacebar: false,
          disabledBuyFeature: false,
          displayNetPosition: false,
          displayRTP: false,
          displaySessionTimer: false,
          minimumRoundDuration: 0,
        },
      },
      round: null,
    });
  }

  if (sub === '/wallet/balance') {
    return sendJson(res, 200, {
      balance: { amount: sess.balanceAmount, currency: sess.currency },
    });
  }

  if (sub === '/wallet/play') {
    const modeLower = String(body.mode || 'base').toLowerCase();
    const modes = betModesForGame(mathGame);
    const costFactor = modes[String(body.mode || 'BASE').toUpperCase()]?.cost ?? 1.0;
    const betBase = Number(body.amount) || 1_000_000;
    const debitAmount = Math.round(betBase * costFactor);
    const seed = sess.seedCounter++;
    const sim = await runMathSdk(mathGame, modeLower, seed);
    const mult = (sim.payoutMultiplier || 0) / 100;
    const payout = Math.round(betBase * mult);
    sess.balanceAmount = Math.max(0, sess.balanceAmount - debitAmount + payout);
    const round = {
      betID: 9000 + seed,
      amount: debitAmount,
      payout,
      payoutMultiplier: mult,
      active: true,
      state: sim.events,
      mode: String(body.mode || 'BASE').toUpperCase(),
      event: null,
    };
    sess.lastRound = round;
    return sendJson(res, 200, {
      balance: { amount: sess.balanceAmount, currency: sess.currency },
      round,
    });
  }

  if (sub === '/wallet/end-round') {
    if (sess.lastRound) sess.lastRound.active = false;
    return sendJson(res, 200, {
      balance: { amount: sess.balanceAmount, currency: sess.currency },
    });
  }

  if (sub === '/bet/event') {
    return sendJson(res, 200, { event: body.event || '0' });
  }

  return sendJson(res, 404, { error: `Endpoint Stake RGS desconhecido: ${sub}` });
}
