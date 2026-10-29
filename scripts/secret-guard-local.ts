import { resolveReleaseManagerConfig } from '../tools/local-release-manager/config.js';
import { runRepoSecretGuard } from '../tools/local-release-manager/secret-guard.js';

const cfg = resolveReleaseManagerConfig();
const res = runRepoSecretGuard(cfg.paymentsDir);
console.log(
  JSON.stringify(
    {
      ok: res.ok,
      repoRoot: cfg.paymentsDir,
      filesScanned: res.filesScanned,
      violationsCount: res.violations.length,
      violations: res.violations
    },
    null,
    2
  )
);
if (!res.ok) process.exitCode = 1;
