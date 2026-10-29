import { pathToFileURL } from 'node:url';
import { checkBundlesForTerminal } from './bundle-checker.js';
import { resolveReleaseManagerConfig } from './config.js';
import { buildReleaseSnapshot, exportReleaseReports } from './graph-reporter.js';

export function parseReleaseCliArgs(rawArgv: string[]): { command: string; json: boolean } {
  const argv = rawArgv[0] === '--' ? rawArgv.slice(1) : rawArgv;
  const command = argv[0] ?? 'report';
  const json = argv.includes('--json');
  return { command, json };
}

export function runReleaseManagerCli(rawArgv: string[]): number {
  const { command, json } = parseReleaseCliArgs(rawArgv);
  const cfg = resolveReleaseManagerConfig();
  const snap = buildReleaseSnapshot(cfg, { checkBundles: checkBundlesForTerminal });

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
        totalPrs: snap.prs.length
      };
      console.log(JSON.stringify(payload, null, 2));
      return 0;
    }
    case 'validate': {
      const incompletePrs = snap.prs.filter((p) => p.incomplete || p.branchMissing);
      const blockedSecrets = snap.secrets.filter((s) => s.publishStatus === 'BLOCKED_HISTORICAL_SECRET');
      const ok = incompletePrs.length === 0;
      if (json) {
        console.log(JSON.stringify({ ok, incompletePrs, blockedSecrets }, null, 2));
      } else {
        console.log(`Validação PRs: total=${snap.prs.length}, incompletas/ausentes=${incompletePrs.length}`);
        for (const s of snap.secrets) {
          console.log(`  [${s.publishStatus}] ${s.terminal} (${s.findings.length} achados sem segredos impressos)`);
        }
      }
      return ok ? 0 : 1;
    }
    case 'graph': {
      const files = exportReleaseReports(cfg, snap);
      console.log(
        JSON.stringify(
          { ok: true, graphFiles: files, conflicts: snap.conflicts.length, equivalents: snap.equivalents.length },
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
      const payload = {
        ok: t4Over500.length === 0,
        totalCommitsChecked: snap.rawCommits.length,
        over400Count: over400.length,
        over500Count: over500.length,
        over500ByTerminal: over500.map((c) => ({
          terminal: c.terminal,
          sha: c.shortSha,
          lines: c.totalChangedLines,
          subject: c.subject
        })),
        largestCommit: largest
          ? {
              terminal: largest.terminal,
              sha: largest.shortSha,
              lines: largest.totalChangedLines,
              subject: largest.subject
            }
          : null,
        commitsWithBinaryFiles: binaries.map((b) => ({
          terminal: b.terminal,
          sha: b.shortSha,
          binaryFiles: b.binaryFiles
        }))
      };
      console.log(JSON.stringify(payload, null, 2));
      return t4Over500.length === 0 ? 0 : 1;
    }
    case 'check-bundles': {
      const payload = {
        ok: snap.bundles.every((b) => b.verifyOk),
        totalBundles: snap.bundles.length,
        bundles: snap.bundles
      };
      console.log(JSON.stringify(payload, null, 2));
      return payload.ok ? 0 : 1;
    }
    case 'export': {
      const files = exportReleaseReports(cfg, snap);
      console.log(JSON.stringify({ ok: true, localOnly: true, exportedFiles: files }, null, 2));
      return 0;
    }
    case 'report': {
      const files = exportReleaseReports(cfg, snap);
      const summary = {
        generatedAt: snap.generatedAt,
        localOnly: true,
        remotePublicationAllowed: false,
        totalPrs: snap.prs.length,
        rawCommits: snap.overlap.rawTotal,
        uniqueCommits: snap.overlap.uniqueCommitCount,
        sharedCommits: snap.overlap.sharedCommits.length,
        equivalentGroups: snap.equivalents.length,
        conflictsCount: snap.conflicts.length,
        bundlesCount: snap.bundles.length,
        secretAudits: snap.secrets.map((s) => ({
          terminal: s.terminal,
          status: s.publishStatus,
          findingsCount: s.findings.length
        })),
        exportedFiles: files
      };
      console.log(JSON.stringify(summary, null, 2));
      return 0;
    }
    default:
      console.error(
        `Comando inválido '${command}'. Use: inventory | validate | graph | check-commit-size | check-bundles | report | export`
      );
      return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = runReleaseManagerCli(process.argv.slice(2));
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
}
