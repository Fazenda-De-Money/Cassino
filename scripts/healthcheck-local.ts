import assert from 'node:assert/strict';

async function main(): Promise<void> {
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? 8082);
  const baseUrl = `http://${host}:${port}`;

  const healthRes = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(2000) });
  assert.equal(healthRes.status, 200, `Esperado /health 200, obtido ${healthRes.status}`);
  const health = (await healthRes.json()) as Record<string, unknown>;
  assert.equal(health.status, 'ok');
  assert.equal(health.simulationOnly, true);

  let readyStatus: number | null = null;
  let readyBody: unknown = null;
  try {
    const readyRes = await fetch(`${baseUrl}/ready`, { signal: AbortSignal.timeout(2000) });
    readyStatus = readyRes.status;
    readyBody = await readyRes.json();
  } catch (error) {
    readyBody = { note: 'Endpoint /ready indisponível', error: String(error) };
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        baseUrl,
        health,
        readyStatus,
        ready: readyBody
      },
      null,
      2
    )
  );
}

void main();
