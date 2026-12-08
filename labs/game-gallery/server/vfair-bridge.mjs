const FAKE_PARTNER_URL = 'http://127.0.0.1:4312';

export async function launchVfairGame(vfairGameId, { currency = 'USD', mode = 'real' } = {}) {
  const signInRes = await fetch(`${FAKE_PARTNER_URL}/api/auth/sign-in`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'player1', password: 'secret' }),
  });
  if (!signInRes.ok) {
    const txt = await signInRes.text();
    throw new Error(`Falha ao autenticar player1 no fake-partner-api (${signInRes.status}): ${txt}`);
  }
  const { accessToken } = await signInRes.json();

  const launchRes = await fetch(`${FAKE_PARTNER_URL}/api/games/launch`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      gameId: vfairGameId,
      currency,
      mode,
      lang: 'en',
      appearance: 'dark',
    }),
  });
  if (!launchRes.ok) {
    const txt = await launchRes.text();
    throw new Error(`Falha ao lançar ${vfairGameId} (${launchRes.status}): ${txt}`);
  }
  const data = await launchRes.json();
  return data.url;
}
