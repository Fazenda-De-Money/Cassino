import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { buildApp } from './app.js';
import { loadConfig } from './security/config.js';

async function main(): Promise<void> {
  const config = loadConfig();
  let logSink: ((line: string) => void) | undefined;

  if (config.logFile) {
    const resolvedLog = resolve(config.logFile);
    mkdirSync(dirname(resolvedLog), { recursive: true });
    logSink = (line: string) => {
      process.stdout.write(`${line}\n`);
      appendFileSync(resolvedLog, `${line}\n`, { encoding: 'utf8', mode: 0o600 });
    };
  }

  const ctx = await buildApp({ config, logSink });
  ctx.webhookWorker.start(25, 50);

  await ctx.app.listen({
    host: ctx.config.host,
    port: ctx.config.port
  });

  ctx.logger.info('server.started', {
    host: ctx.config.host,
    port: ctx.config.port,
    ledgerMode: ctx.config.ledgerMode,
    simulationOnly: true
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    ctx.logger.info('server.stopping', { signal });
    await ctx.webhookWorker.stopAsync();
    await ctx.close();
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

void main();
