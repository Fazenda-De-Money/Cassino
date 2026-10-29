import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  ServiceManifestSchema,
  type ServiceManifest,
  type ServiceSpec
} from './schema.js';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);
const FORBIDDEN_SECRET_VALUE_PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/i,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  /\bsk_(live|test)_[A-Za-z0-9]{12,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/
];

export interface ControlPlanePaths {
  devRoot: string;
  financialCoreDir: string;
  gameEngineDir: string;
  backofficeDir: string;
  paymentsDir: string;
  playerFrontendDir: string;
  envProfile: string;
  stateDir: string;
  logsDir: string;
  ownedPidsFile: string;
  stateHistoryFile: string;
  qaReportFile: string;
}

export interface LoadedManifest {
  manifestPath: string;
  paths: ControlPlanePaths;
  manifest: ServiceManifest;
}

export interface PermissionIssue {
  path: string;
  modeOctal: string;
  severity: 'WARN' | 'HIGH';
  detail: string;
}

export function resolveControlPlanePaths(
  env: NodeJS.ProcessEnv = process.env,
  paymentsRoot: string = process.cwd()
): ControlPlanePaths {
  const normalizedPayments = resolve(paymentsRoot);
  const devRoot = resolve(env.CORE_ZERO_DEV_ROOT?.trim() || dirname(normalizedPayments));
  const backofficeDir = resolve(
    env.CORE_ZERO_BACKOFFICE_DIR?.trim() || resolve(devRoot, 'core-zero-t03-backoffice')
  );
  const t3PlayerApp = resolve(backofficeDir, 'apps/player');
  const defaultPlayerDir = existsSync(t3PlayerApp)
    ? t3PlayerApp
    : resolve(devRoot, 'core-zero-player-frontend');
  const stateDir = resolve(normalizedPayments, '.local-control-plane');
  return {
    devRoot,
    financialCoreDir: resolve(
      env.CORE_ZERO_FINANCIAL_CORE_DIR?.trim() || resolve(devRoot, 'core-zero-financial-core')
    ),
    gameEngineDir: resolve(
      env.CORE_ZERO_GAME_ENGINE_DIR?.trim() || resolve(devRoot, 'core-zero-t02-game-engine')
    ),
    backofficeDir,
    paymentsDir: resolve(env.CORE_ZERO_PAYMENTS_DIR?.trim() || normalizedPayments),
    playerFrontendDir: resolve(env.CORE_ZERO_PLAYER_FRONTEND_DIR?.trim() || defaultPlayerDir),
    envProfile: env.CORE_ZERO_ENV?.trim() || env.NODE_ENV?.trim() || 'development',
    stateDir,
    logsDir: resolve(stateDir, 'logs'),
    ownedPidsFile: resolve(stateDir, 'owned-pids.json'),
    stateHistoryFile: resolve(stateDir, 'state-history.jsonl'),
    qaReportFile: resolve(stateDir, 'qa-report.json')
  };
}

function expandPlaceholders(raw: string, paths: ControlPlanePaths): string {
  return raw
    .replaceAll('${DEV_ROOT}', paths.devRoot)
    .replaceAll('${FINANCIAL_CORE_DIR}', paths.financialCoreDir)
    .replaceAll('${GAME_ENGINE_DIR}', paths.gameEngineDir)
    .replaceAll('${BACKOFFICE_DIR}', paths.backofficeDir)
    .replaceAll('${PAYMENTS_DIR}', paths.paymentsDir)
    .replaceAll('${PLAYER_FRONTEND_DIR}', paths.playerFrontendDir);
}

function expandServiceSpec(spec: ServiceSpec, paths: ControlPlanePaths): ServiceSpec {
  return {
    ...spec,
    worktreePath: spec.worktreePath ? expandPlaceholders(spec.worktreePath, paths) : null,
    requiredPaths: spec.requiredPaths.map((p) => expandPlaceholders(p, paths)),
    logFile: spec.logFile ? expandPlaceholders(spec.logFile, paths) : null,
    start: spec.start
      ? {
          command: spec.start.command,
          args: spec.start.args.map((a) => expandPlaceholders(a, paths)),
          cwd: expandPlaceholders(spec.start.cwd, paths),
          env: Object.fromEntries(
            Object.entries(spec.start.env).map(([k, v]) => [k, expandPlaceholders(v, paths)])
          )
        }
      : null
  };
}

export function assertManifestSecurity(rawJsonText: string, manifest: ServiceManifest): void {
  for (const rx of FORBIDDEN_SECRET_VALUE_PATTERNS) {
    if (rx.test(rawJsonText)) {
      throw new Error('Manifesto recusado: padrão de segredo literal detectado no manifesto.');
    }
  }
  const seenIds = new Set<string>();
  const seenPorts = new Set<number>();
  for (const svc of manifest.services) {
    if (!LOOPBACK_HOSTS.has(svc.host.toLowerCase())) {
      throw new Error(`Host não-loopback proibido no serviço '${svc.id}': '${svc.host}'.`);
    }
    if (seenIds.has(svc.id)) {
      throw new Error(`Serviço duplicado no manifesto: '${svc.id}'.`);
    }
    if (seenPorts.has(svc.port)) {
      throw new Error(`Porta duplicada no manifesto: ${svc.port}.`);
    }
    seenIds.add(svc.id);
    seenPorts.add(svc.port);
    for (const [k, v] of Object.entries(svc.start?.env ?? {})) {
      if (/(SECRET|TOKEN|PASSWORD|API_KEY|PEPPER)/i.test(k) && v.trim().length > 0) {
        throw new Error(`Variável sensível '${k}' não pode ter valor hardcoded no manifesto.`);
      }
    }
  }
}

export function loadServiceManifest(options?: {
  manifestPath?: string;
  env?: NodeJS.ProcessEnv;
  paymentsRoot?: string;
}): LoadedManifest {
  const paymentsRoot = options?.paymentsRoot ?? process.cwd();
  const paths = resolveControlPlanePaths(options?.env ?? process.env, paymentsRoot);
  const manifestPath = resolve(
    options?.manifestPath ??
      resolve(paths.paymentsDir, 'tools/local-control-plane/config/services.manifest.json')
  );
  const rawText = readFileSync(manifestPath, 'utf8');
  const parsed = ServiceManifestSchema.parse(JSON.parse(rawText));
  const expanded: ServiceManifest = {
    ...parsed,
    services: parsed.services.map((svc) => expandServiceSpec(svc, paths))
  };
  assertManifestSecurity(rawText, expanded);
  return { manifestPath, paths, manifest: expanded };
}

export function commandExists(cmd: string): boolean {
  try {
    execFileSync('which', [cmd], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

export function evaluateServicePresence(svc: ServiceSpec): {
  configured: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  if (svc.worktreePath && !existsSync(svc.worktreePath)) {
    reasons.push(`Diretório ausente: ${svc.worktreePath}`);
  }
  for (const reqPath of svc.requiredPaths) {
    if (!existsSync(reqPath)) {
      reasons.push(`Artefato ausente: ${reqPath}`);
    }
  }
  if (svc.requiredCommand && !commandExists(svc.requiredCommand)) {
    reasons.push(`Comando ausente no PATH: ${svc.requiredCommand}`);
  }
  return { configured: reasons.length === 0, reasons };
}

export function auditLocalPermissions(paths: ControlPlanePaths): PermissionIssue[] {
  const candidates = [
    resolve(paths.paymentsDir, '.env'),
    resolve(paths.paymentsDir, '.env.local'),
    paths.stateDir,
    paths.ownedPidsFile,
    resolve(paths.paymentsDir, 'data/payments-runtime.sqlite'),
    resolve(paths.paymentsDir, 'data/payments-runtime.log')
  ];
  const issues: PermissionIssue[] = [];
  for (const filePath of candidates) {
    if (!existsSync(filePath)) continue;
    const mode = statSync(filePath).mode & 0o777;
    if ((mode & 0o007) !== 0) {
      issues.push({
        path: filePath,
        modeOctal: `0o${mode.toString(8).padStart(3, '0')}`,
        severity: 'HIGH',
        detail: 'Permissão world-accessible detectada em arquivo/diretório local sensível.'
      });
    } else if ((mode & 0o070) !== 0 && !statSync(filePath).isDirectory()) {
      issues.push({
        path: filePath,
        modeOctal: `0o${mode.toString(8).padStart(3, '0')}`,
        severity: 'WARN',
        detail: 'Arquivo legível/gravável por grupo; recomendado 0o600.'
      });
    }
  }
  return issues;
}
