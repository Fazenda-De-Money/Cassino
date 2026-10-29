import { auditLocalPermissions, type LoadedManifest } from '../config/loader.js';
import { collectSystemHealth } from '../monitoring/probes.js';
import { listListeningTcpPorts } from '../runtime/ports.js';

export interface DoctorCheck {
  id: string;
  status: 'PASS' | 'WARN' | 'FAIL';
  detail: string;
}

export interface DoctorReport {
  checkedAt: string;
  ok: boolean;
  checks: DoctorCheck[];
}

export async function runDoctorDiagnostics(loaded: LoadedManifest): Promise<DoctorReport> {
  const checks: DoctorCheck[] = [];
  checks.push({
    id: 'manifest-loopback-and-no-secrets',
    status: 'PASS',
    detail: `Manifesto validado (${loaded.manifest.services.length} serviços) em loopback estrito sem segredos.`
  });

  const permIssues = auditLocalPermissions(loaded.paths);
  if (permIssues.length === 0) {
    checks.push({
      id: 'local-file-permissions',
      status: 'PASS',
      detail: 'Nenhum arquivo local sensível com permissão excessiva.'
    });
  } else {
    for (const issue of permIssues) {
      checks.push({
        id: `perm:${issue.path}`,
        status: issue.severity === 'HIGH' ? 'FAIL' : 'WARN',
        detail: `${issue.path} (${issue.modeOctal}): ${issue.detail}`
      });
    }
  }

  const listeners = listListeningTcpPorts();
  const nonLoopbackManaged = listeners.filter((l) => {
    const isManagedPort = loaded.manifest.services.some((s) => s.port === l.port);
    return isManagedPort && (l.bindAddress === '0.0.0.0' || l.bindAddress === '*' || l.bindAddress === '[::]');
  });
  checks.push(
    nonLoopbackManaged.length === 0
      ? {
          id: 'ports-loopback-only',
          status: 'PASS',
          detail: 'Todas as portas gerenciadas ativas estão presas estritamente a 127.0.0.1/::1.'
        }
      : {
          id: 'ports-loopback-only',
          status: 'FAIL',
          detail: `Portas expostas fora do loopback: ${nonLoopbackManaged.map((p) => p.port).join(', ')}`
        }
  );

  const health = await collectSystemHealth(loaded);
  const duplicated = health.services.filter((s) => s.process.duplicateDetected);
  checks.push(
    duplicated.length === 0
      ? { id: 'duplicate-processes', status: 'PASS', detail: 'Zero processos duplicados detectados.' }
      : {
          id: 'duplicate-processes',
          status: 'FAIL',
          detail: `Duplicidade detectada em: ${duplicated.map((d) => `${d.id}(pids=${d.process.pids.join(',')})`).join('; ')}`
        }
  );

  for (const s of health.services) {
    const origin = s.originWorktree ? ` | origem=${s.originWorktree}` : '';
    if (s.status === 'NOT_CONFIGURED') {
      checks.push({
        id: `service:${s.id}`,
        status: 'WARN',
        detail: `NOT_CONFIGURED (${s.port}) — ${s.configReasons.join('; ')}`
      });
    } else if (s.status === 'OFFLINE') {
      checks.push({
        id: `service:${s.id}`,
        status: 'WARN',
        detail: `OFFLINE em ${s.host}:${s.port} (${s.liveness.detail})${origin}`
      });
    } else if (s.status === 'DEGRADED' && s.readiness.ok === true && !s.dependencyChainOk) {
      const brokenDeps = s.dependencies.filter((d) => d.status !== 'ONLINE').map((d) => `${d.id}=${d.status}`);
      checks.push({
        id: `service:${s.id}`,
        status: 'WARN',
        detail: `DEGRADED em ${s.host}:${s.port} apenas por dependência externa (${brokenDeps.join(', ')})${origin}`
      });
    } else if (s.status === 'DEGRADED' || s.status === 'UNAVAILABLE') {
      checks.push({
        id: `service:${s.id}`,
        status: 'FAIL',
        detail: `${s.status} em ${s.host}:${s.port} (${s.readiness.detail})${origin}`
      });
    } else {
      checks.push({
        id: `service:${s.id}`,
        status: 'PASS',
        detail: `ONLINE em ${s.host}:${s.port} (${s.readiness.latencyMs ?? 0}ms, pid=${s.process.pids.join(',') || 'n/a'})${origin}`
      });
    }
  }

  return {
    checkedAt: new Date().toISOString(),
    ok: checks.every((c) => c.status !== 'FAIL'),
    checks
  };
}
