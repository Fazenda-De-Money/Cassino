// Guarda anti-bot do cadastro: o trio que robô de formulário não passa —
// honeypot preenchido, formulário submetido rápido demais e volume por IP.
// Sem serviço externo: o próprio processo decide e o limite vive em memória
// (instância única atrás do proxy do cais).
export const REGISTER_MIN_FORM_MS = 3000;
export const REGISTER_MAX_PER_IP_PER_HOUR = 5;
const HOUR_MS = 60 * 60 * 1000;

export interface RegisterGuardProbe {
  website?: unknown;
  elapsedMs?: unknown;
  notRobot?: unknown;
}

export function registerGuardError(probe: RegisterGuardProbe): string | null {
  if (typeof probe.website === "string" && probe.website.trim().length > 0) {
    return "Cadastro feito pelo formulário, não pelo robô.";
  }
  const elapsed = Number(probe.elapsedMs);
  if (!Number.isFinite(elapsed) || elapsed < REGISTER_MIN_FORM_MS) {
    return "O formulário foi enviado rápido demais; abra-o de novo com calma.";
  }
  if (probe.notRobot !== true) {
    return 'Marque "Não sou um robô" para continuar.';
  }
  return null;
}

const hits = new Map<string, number[]>();

export function registerRateLimited(ip: string, now: number = Date.now()): boolean {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < HOUR_MS);
  if (recent.length >= REGISTER_MAX_PER_IP_PER_HOUR) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}