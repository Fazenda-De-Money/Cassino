export type RiskRuleCode =
  | 'MULTIPLE_AUTH_FAILURES'
  | 'ABNORMAL_SESSION_CHANGE'
  | 'SUSPICIOUS_ADMIN_ACCESS'
  | 'EXCESSIVE_REQUESTS'
  | 'DUPLICATE_OPERATIONS'
  | 'RECORD_INCONSISTENCY'
  | 'ABNORMAL_TOKEN_USAGE'
  | 'PERMISSION_CHANGE_ATTEMPT'
  | 'API_EXPLOIT_ATTEMPT';

export interface RiskRuleDefinition {
  code: RiskRuleCode;
  defaultWeight: number;
  maxContribution: number;
  windowMinutes: number;
  titlePtBr: string;
  descriptionPtBr: string;
}

export const RISK_RULES: Record<RiskRuleCode, RiskRuleDefinition> = {
  MULTIPLE_AUTH_FAILURES: {
    code: 'MULTIPLE_AUTH_FAILURES',
    defaultWeight: 20,
    maxContribution: 40,
    windowMinutes: 30,
    titlePtBr: 'Múltiplas falhas de autenticação',
    descriptionPtBr: 'Tentativas repetidas de login com credenciais inválidas ou conta bloqueada.'
  },
  ABNORMAL_SESSION_CHANGE: {
    code: 'ABNORMAL_SESSION_CHANGE',
    defaultWeight: 25,
    maxContribution: 50,
    windowMinutes: 60,
    titlePtBr: 'Mudança anormal de sessão',
    descriptionPtBr: 'Alteração abrupta de IP combinada com mudança de User-Agent/fingerprint na mesma sessão.'
  },
  SUSPICIOUS_ADMIN_ACCESS: {
    code: 'SUSPICIOUS_ADMIN_ACCESS',
    defaultWeight: 30,
    maxContribution: 60,
    windowMinutes: 60,
    titlePtBr: 'Acesso administrativo suspeito',
    descriptionPtBr: 'Tentativa de acesso administrativo sem step-up válido ou por papel sem privilégio.'
  },
  EXCESSIVE_REQUESTS: {
    code: 'EXCESSIVE_REQUESTS',
    defaultWeight: 15,
    maxContribution: 30,
    windowMinutes: 15,
    titlePtBr: 'Excesso de requisições',
    descriptionPtBr: 'Ultrapassagem de limite de taxa (rate limit / velocity check).'
  },
  DUPLICATE_OPERATIONS: {
    code: 'DUPLICATE_OPERATIONS',
    defaultWeight: 10,
    maxContribution: 30,
    windowMinutes: 30,
    titlePtBr: 'Duplicação de operações',
    descriptionPtBr: 'Reenvio repetido de eventos/operações idempotentes ou tentativas concorrentes duplicadas.'
  },
  RECORD_INCONSISTENCY: {
    code: 'RECORD_INCONSISTENCY',
    defaultWeight: 35,
    maxContribution: 70,
    windowMinutes: 120,
    titlePtBr: 'Inconsistência entre registros',
    descriptionPtBr: 'Divergência de valor, estado ou partida contábil entre sistema local, provedor e ledger.'
  },
  ABNORMAL_TOKEN_USAGE: {
    code: 'ABNORMAL_TOKEN_USAGE',
    defaultWeight: 35,
    maxContribution: 70,
    windowMinutes: 60,
    titlePtBr: 'Uso anormal de tokens',
    descriptionPtBr: 'Uso de token já revogado ou apresentação de assinatura de webhook inválida/expirada.'
  },
  PERMISSION_CHANGE_ATTEMPT: {
    code: 'PERMISSION_CHANGE_ATTEMPT',
    defaultWeight: 40,
    maxContribution: 80,
    windowMinutes: 120,
    titlePtBr: 'Tentativa de alteração de permissões',
    descriptionPtBr: 'Tentativa de escalação de privilégio ou envio de papel privilegiado em rota pública.'
  },
  API_EXPLOIT_ATTEMPT: {
    code: 'API_EXPLOIT_ATTEMPT',
    defaultWeight: 35,
    maxContribution: 70,
    windowMinutes: 60,
    titlePtBr: 'Tentativa de exploração da API',
    descriptionPtBr: 'Prototype pollution, confirmação forjada pelo cliente ou payload malformado suspeito.'
  }
};

export type RiskBand = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export function classifyRiskBand(score: number): RiskBand {
  if (score >= 75) return 'CRITICAL';
  if (score >= 50) return 'HIGH';
  if (score >= 25) return 'MEDIUM';
  return 'LOW';
}
