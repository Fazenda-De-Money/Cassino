import { afterEach, describe, expect, it } from 'vitest';
import { escapeHtml, renderReleaseDashboardHtml } from '../dashboard-html.js';
import { startReleaseDashboardServer, type StartedDashboardServer } from '../dashboard-server.js';
import type { ReleaseSnapshot } from '../graph-reporter.js';

describe('Local Release Dashboard (somente leitura 127.0.0.1)', () => {
  let srv: StartedDashboardServer | null = null;

  afterEach(async () => {
    if (srv) {
      await srv.close();
      srv = null;
    }
  });

  it('escapa HTML malicioso, omite botoes/forms de publicacao e exibe visao geral', () => {
    expect(escapeHtml('<script>alert("x")</script>')).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    const mockSnap = {
      generatedAt: '2026-12-03T19:00:00.000Z',
      localOnly: true,
      remotePublicationAllowed: false,
      rootCommitsByTerminal: { T1: ['77f32f7'], T4: ['b41235f'] },
      activeHeads: {},
      prs: [],
      secondaryT1PrCount: 0,
      rawCommits: [],
      overlap: { rawTotal: 1, uniqueCommitCount: 1, overlapCount: 0, sharedCommits: [] },
      equivalents: [],
      conflicts: [],
      mergeTreePairs: [],
      bundles: [],
      recoveryMatrix: [],
      secrets: [],
      gen2Inventory: {
        generatedAt: '2026-12-03T19:00:00.000Z',
        repositories: [],
        totalUniqueCommitsGlobal: 1,
        totalUniquePrsAcrossWorktrees: 0
      },
      consistentSnapshot: {
        schemaVersion: '2.0',
        capturedAt: '2026-12-03T19:00:00.000Z',
        attempt: 1,
        consistent: true,
        driftedWorktrees: [],
        entries: []
      }
    } as unknown as ReleaseSnapshot;

    const html = renderReleaseDashboardHtml(mockSnap);
    expect(html).toContain('LOCAL_ONLY = TRUE');
    expect(html).toContain('REMOTE_PUBLICATION_ALLOWED = FALSE');
    expect(html.toLowerCase()).not.toContain('<form');
    expect(html.toLowerCase()).not.toContain('<script src=');
    expect(html).not.toContain('cdn.jsdelivr');
    expect(html).not.toContain('ghp_');
  });

  it('serve GET /, GET /api/snapshot, GET /metrics e bloqueia POST com 405 em loopback', async () => {
    srv = await startReleaseDashboardServer({ port: 0 });
    expect(srv.host).toBe('127.0.0.1');

    const rootRes = await fetch(srv.url);
    expect(rootRes.status).toBe(200);
    const rootHtml = await rootRes.text();
    expect(rootHtml).toContain('CORE_ZERO — Painel Local de Release');
    expect(rootHtml).toContain('core-zero-t02-game-engine');

    const snapRes = await fetch(`${srv.url}api/snapshot`);
    expect(snapRes.status).toBe(200);
    const snapJson = (await snapRes.json()) as { snapshot: { localOnly: boolean }; observability: { otelScope: string } };
    expect(snapJson.snapshot.localOnly).toBe(true);
    expect(snapJson.observability.otelScope).toBe('core-zero.local-control-plane/0.9d');

    const metricsRes = await fetch(`${srv.url}metrics`);
    expect(metricsRes.status).toBe(200);
    const metricsBody = await metricsRes.text();
    expect(metricsBody).toContain('# TYPE core_zero_service_up gauge');

    const postRes = await fetch(srv.url, { method: 'POST' });
    expect(postRes.status).toBe(405);
  }, 30000);
});
