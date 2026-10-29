import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export interface TerminalRepoConfig {
  id: 'T1' | 'T2' | 'T3' | 'T4';
  label: string;
  repoName: 'core-zero-financial-core' | 'core-zero';
  repoRoot: string;
  secondaryRepoRoot?: string;
  pendingPrDir: string;
  defaultBaselineRef: string;
  bundleSearchRoots: string[];
}

export interface ReleaseManagerConfig {
  devRoot: string;
  paymentsDir: string;
  outputDir: string;
  terminals: TerminalRepoConfig[];
}

export function resolveReleaseManagerConfig(
  env: NodeJS.ProcessEnv = process.env,
  paymentsRoot: string = process.cwd()
): ReleaseManagerConfig {
  const paymentsDir = resolve(env.CORE_ZERO_PAYMENTS_DIR?.trim() || paymentsRoot);
  const devRoot = resolve(env.CORE_ZERO_DEV_ROOT?.trim() || dirname(paymentsDir));
  const t1Dir = resolve(env.CORE_ZERO_FINANCIAL_CORE_DIR?.trim() || resolve(devRoot, 'core-zero-financial-core'));
  const t1WtDir = resolve(devRoot, 'core-zero-financial-core-wt-07c');
  const t2Dir = resolve(env.CORE_ZERO_GAME_ENGINE_DIR?.trim() || resolve(devRoot, 'core-zero-t02-game-engine'));
  const t3Dir = resolve(env.CORE_ZERO_BACKOFFICE_DIR?.trim() || resolve(devRoot, 'core-zero-t03-backoffice'));

  const terminals: TerminalRepoConfig[] = [
    {
      id: 'T1',
      label: 'Terminal 1 (Financial Core)',
      repoName: 'core-zero-financial-core',
      repoRoot: t1Dir,
      secondaryRepoRoot: existsSync(t1WtDir) ? t1WtDir : undefined,
      pendingPrDir: resolve(t1Dir, 'docs/pending-prs/terminal-01'),
      defaultBaselineRef: 'feat/mission-01-financial-core',
      bundleSearchRoots: [resolve(t1Dir, '.runtime/bundles')]
    },
    {
      id: 'T2',
      label: 'Terminal 2 (Game Engine)',
      repoName: 'core-zero',
      repoRoot: t2Dir,
      pendingPrDir: resolve(t2Dir, 'docs/pending-prs/terminal-02'),
      defaultBaselineRef: 'main',
      bundleSearchRoots: [resolve(t2Dir, 'reports/bundles')]
    },
    {
      id: 'T3',
      label: 'Terminal 3 (Back-office)',
      repoName: 'core-zero',
      repoRoot: t3Dir,
      pendingPrDir: resolve(t3Dir, 'docs/pending-prs/terminal-03'),
      defaultBaselineRef: 'main',
      bundleSearchRoots: [devRoot, resolve(t3Dir, 'reports'), resolve(t3Dir, '.local-recovery')]
    },
    {
      id: 'T4',
      label: 'Terminal 4 (Payments, Risk & Security)',
      repoName: 'core-zero',
      repoRoot: paymentsDir,
      pendingPrDir: resolve(paymentsDir, 'docs/pending-prs/terminal-04'),
      defaultBaselineRef: 'main',
      bundleSearchRoots: [resolve(paymentsDir, '.local-recovery/terminal-04')]
    }
  ];

  return {
    devRoot,
    paymentsDir,
    outputDir: resolve(paymentsDir, 'reports/release'),
    terminals
  };
}
