import { buildApp } from './app.js';

async function main(): Promise<void> {
  const ctx = await buildApp();
  ctx.webhookWorker.start(50);

  await ctx.app.listen({
    host: ctx.config.host,
    port: ctx.config.port
  });

  ctx.logger.info('server.started', {
    host: ctx.config.host,
    port: ctx.config.port,
    simulationOnly: true
  });

  const shutdown = async () => {
    ctx.logger.info('server.stopping');
    await ctx.close();
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown();
  });
  process.on('SIGTERM', () => {
    void shutdown();
  });
}

void main();
