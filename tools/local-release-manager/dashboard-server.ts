import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { loadServiceManifest } from '../local-control-plane/config/loader.js';
import {
  collectLocalObservability,
  renderPrometheusMetricsText
} from '../local-control-plane/monitoring/observability.js';
import { checkBundlesForTerminal } from './bundle-checker.js';
import { resolveReleaseManagerConfig } from './config.js';
import { renderReleaseDashboardHtml } from './dashboard-html.js';
import { buildReleaseSnapshot } from './graph-reporter.js';

export interface StartedDashboardServer {
  host: '127.0.0.1';
  port: number;
  url: string;
  close: () => Promise<void>;
}

export async function startReleaseDashboardServer(opts?: {
  port?: number;
  paymentsDir?: string;
}): Promise<StartedDashboardServer> {
  const host = '127.0.0.1' as const;
  const requestedPort = opts?.port ?? 8095;
  const cfg = resolveReleaseManagerConfig(opts?.paymentsDir ? { paymentsDir: opts.paymentsDir } : undefined);
  const manifest = loadServiceManifest({ paymentsRoot: cfg.paymentsDir });
  let cachedSnap: { at: number; value: Awaited<ReturnType<typeof buildReleaseSnapshot>> } | null = null;
  const getSnapshot = async () => {
    if (cachedSnap && Date.now() - cachedSnap.at < 15_000) return cachedSnap.value;
    const value = await buildReleaseSnapshot(cfg, { checkBundles: checkBundlesForTerminal });
    cachedSnap = { at: Date.now(), value };
    return value;
  };

  const server = http.createServer(async (req, res) => {
    const method = (req.method ?? 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8', Allow: 'GET, HEAD' });
      res.end(JSON.stringify({ error: 'Method Not Allowed', readOnly: true, localOnly: true }));
      return;
    }

    const urlPath = (req.url ?? '/').split('?')[0] ?? '/';
    try {
      if (urlPath === '/metrics') {
        const obs = await collectLocalObservability(manifest);
        const body = renderPrometheusMetricsText(obs);
        res.writeHead(200, {
          'Content-Type': 'text/plain; version=0.0.4; charset=utf-8',
          'Cache-Control': 'no-store'
        });
        res.end(method === 'HEAD' ? undefined : body);
        return;
      }

      if (urlPath === '/api/snapshot') {
        const [snap, obs] = await Promise.all([getSnapshot(), collectLocalObservability(manifest)]);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store'
        });
        res.end(method === 'HEAD' ? undefined : JSON.stringify({ snapshot: snap, observability: obs }, null, 2));
        return;
      }

      if (urlPath === '/' || urlPath === '/dashboard') {
        const [snap, obs] = await Promise.all([getSnapshot(), collectLocalObservability(manifest)]);
        const html = renderReleaseDashboardHtml(snap, obs);
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'no-store'
        });
        res.end(method === 'HEAD' ? undefined : html);
        return;
      }

      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Not Found' }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Internal Error' }));
    }
  });

  await new Promise<void>((resolveReady, rejectReady) => {
    server.once('error', rejectReady);
    server.listen(requestedPort, host, () => {
      server.off('error', rejectReady);
      resolveReady();
    });
  });

  const addr = server.address() as AddressInfo;
  return {
    host,
    port: addr.port,
    url: `http://${host}:${addr.port}/`,
    close: () =>
      new Promise<void>((resolveClose, rejectClose) => {
        server.close((err) => (err ? rejectClose(err) : resolveClose()));
      })
  };
}
