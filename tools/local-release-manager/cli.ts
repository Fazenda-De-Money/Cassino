import { pathToFileURL } from 'node:url';
import { loadServiceManifest } from '../local-control-plane/config/loader.js';
import { collectLocalObservability } from '../local-control-plane/monitoring/observability.js';
import { checkBundlesForTerminal } from './bundle-checker.js';
import { resolveReleaseManagerConfig } from './config.js';
import { startReleaseDashboardServer } from './dashboard-server.js';
import { buildReleaseSnapshot, exportReleaseReports } from './graph-reporter.js';
import { runRepoSecretGuard } from './secret-guard.js';

export function parseReleaseCliArgs(rawArgv: string[]): {
  command: string;
  json: boolean;
  port: number;
  host: string;
} {
  const argv = rawArgv[0] === '--' ? rawArgv.slice(1) : rawArgv;
  const command = argv[0] ?? 'report';
  const json = argv.includes('--json');
  const pIdx = argv.indexOf('--port');
  const port = pIdx >= 0 && argv[pIdx + 1] ? Number(argv[pIdx + 1]) || 8095 : 8095;
  const host = '127.0.0.1';
  return { command, json, port, host };
}

export async function runReleaseManagerCli(rawArgv: string[]): Promise<number> {
  const { command, json, port } = parseReleaseCliArgs(rawArgv);
  const cfg = resolveReleaseManagerConfig();

  if (command === 'secret-guard') {
    const res = runRepoSecretGuard(cfg.paymentsDir);
    console.log(JSON.stringify(res, null, 2));
    return res.ok ? 0 : 1;
  }

  if (command === 'dashboard') {
    const srv = await startReleaseDashboardServer({ port, paymentsDir: cfg.paymentsDir });
    console.log(JSON.stringify({ ok: true, localOnly: true, readOnly: true, url: srv.url, endpoints: ['/', '/api/snapshot', '/metrics'] }, null, 2));
    await new Promise<void>((resolveStop) => {
      const stop = () => {
        void srv.close().finally(resolveStop);
      };
      process.once('SIGINT', stop);
      process.once('SIGTERM', stop);
    });
    return 0;
  }

  const snap = await buildReleaseSnapshot(cfg, { checkBundles: checkBundlesForTerminal });

  switch (command) {
    case 'inventory': {
      const payload = {
        terminals: cfg.terminals.map((t) => ({
          id: t.id,
          repoName: t.repoName,
          activeHead: snap.activeHeads[t.id],
          roots: snap.rootCommitsByTerminal[t.id],
          prsCount: snap.prs.filter((p) => p.terminal === t.id).length,
          commitsCount: snap.rawCommits.filter((c) => c.terminal === t.id).length
        })),
        rawCommits: snap.overlap.rawTotal,
        uniqueCommits: snap.overlap.uniqueCommitCount,
        gen2UniqueCommitsGlobal: snap.gen2Inventory.totalUniqueCommitsGlobal,
        gen2UniquePrsAcrossWorktrees: snap.gen2Inventory.totalUniquePrsAcrossWorktrees,
        totalPrs: snap.prs.length
      };
      console.log(JSON.stringify(payload, null, 2));
      return 0;
    }
    case 'snapshot': {
      console.log(JSON.stringify(snap.consistentSnapshot, null, 2));
      return snap.consistentSnapshot.consistent ? 0 : 1;
    }
    case 'validate': {
      const incompletePrs = snap.prs.filter((p) => p.incomplete || p.branchMissing);
      const blockedSecrets = snap.secrets.filter((s) => s.publishStatus !== 'CLEAN');
      const ok = incompletePrs.length === 0;
      if (json) {
        console.log(JSON.stringify({ ok, incompletePrs, blockedSecrets }, null, 2));
      } else {
        console.log(`Validação PRs: total=${snap.prs.length}, incompletas/ausentes=${incompletePrs.length}`);
        for (const s of snap.secrets) {
          console.log(
            `  [${s.publishStatus}] ${s.terminal} (wtClean=${s.workingTreeClean}, histClean=${s.fullHistoryClean}, achados=${s.findings.length})`
          );
        }
      }
      return ok ? 0 : 1;
    }
    case 'graph': {
      const files = exportReleaseReports(cfg, snap);
      console.log(
        JSON.stringify(
          { ok: true, graphFiles: files, conflicts: snap.conflicts.length, mergeTreePairs: snap.mergeTreePairs.length },
          null,
          2
        )
      );
      return 0;
    }
    case 'check-commit-size': {
      const over500 = snap.rawCommits.filter((c) => c.exceeds500);
      const over400 = snap.rawCommits.filter((c) => c.exceeds400);
      const binaries = snap.rawCommits.filter((c) => c.binaryFiles.length > 0);
      const largest = snap.rawCommits.reduce(
        (acc, c) => (c.totalChangedLines > acc.totalChangedLines ? c : acc),
        snap.rawCommits[0]!
      );
      const t4Over500 = over500.filter((c) => c.terminal === 'T4');
      console.log(
        JSON.stringify(
          {
            ok: t4Over500.length === 0,
            totalCommitsChecked: snap.rawCommits.length,
            over400Count: over400.length,
            over500Count: over500.length,
            largestCommit: largest
              ? { terminal: largest.terminal, sha: largest.shortSha, lines: largest.totalChangedLines, subject: largest.subject }
              : null,
            commitsWithBinaryFiles: binaries.map((b) => ({ terminal: b.terminal, sha: b.shortSha, binaryFiles: b.binaryFiles }))
          },
          null,
          2
        )
      );
      return t4Over500.length === 0 ? 0 : 1;
    }
    case 'check-bundles': {
      const payload = {
        ok: snap.bundles.every((b) => b.verifyOk),
        totalBundles: snap.bundles.length,
        recoveryMatrix: snap.recoveryMatrix,
        bundles: snap.bundles
      };
      console.log(JSON.stringify(payload, null, 2));
      return payload.ok ? 0 : 1;
    }
    case 'export': {
      const manifest = loadServiceManifest({ paymentsRoot: cfg.paymentsDir });
      const obs = await collectLocalObservability(manifest);
      const files = exportReleaseReports(cfg, snap, obs);
      console.log(JSON.stringify({ ok: true, localOnly: true, exportedFiles: files }, null, 2));
      return 0;
    }
    case 'report': {
      const manifest = loadServiceManifest({ paymentsRoot: cfg.paymentsDir });
      const obs = await collectLocalObservability(manifest);
      const files = exportReleaseReports(cfg, snap, obs);
      console.log(
        JSON.stringify(
          {
            generatedAt: snap.generatedAt,
            localOnly: true,
            remotePublicationAllowed: false,
            totalPrs: snap.prs.length,
            rawCommits: snap.overlap.rawTotal,
            uniqueCommits: snap.overlap.uniqueCommitCount,
            gen2UniqueCommitsGlobal: snap.gen2Inventory.totalUniqueCommitsGlobal,
            consistentSnapshot: snap.consistentSnapshot.consistent,
            bundlesCount: snap.bundles.length,
            secretAudits: snap.secrets.map((s) => ({
              terminal: s.terminal,
              gateStatus: s.publishStatus,
              workingTreeClean: s.workingTreeClean,
              fullHistoryClean: s.fullHistoryClean,
              findingsCount: s.findings.length
            })),
            exportedFiles: files
          },
          null,
          2
        )
      );
      return 0;
    }
    default:
      console.error(
        `Comando inválido '${command}'. Use: inventory | validate | graph | check-commit-size | check-bundles | report | export | snapshot | secret-guard | dashboard`
      );
      return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runReleaseManagerCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exitCode = 1;
    });
}
