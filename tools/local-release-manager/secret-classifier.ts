export type CredentialClassification =
  | 'ACTIVE_CREDENTIAL'
  | 'REVOKED_CREDENTIAL'
  | 'SYNTHETIC'
  | 'FIXTURE'
  | 'PLACEHOLDER'
  | 'FALSE_POSITIVE'
  | 'UNVERIFIABLE';

export type HistoricalSecretGateStatus =
  | 'CLEAN'
  | 'REVIEW_REQUIRED'
  | 'ROTATION_REQUIRED'
  | 'BLOCKED_HISTORICAL_SECRET'
  | 'BLOCKED_UNVERIFIED_HISTORY';

export interface ClassifiedFindingInput {
  terminal: 'T1' | 'T2' | 'T3' | 'T4';
  source: 'gitleaks_git' | 'git_history_credential_pattern' | 'runtime_artifact' | 'tag_or_config';
  ruleId: string;
  file: string;
  commitShort: string;
  stillInHead: boolean;
}

export function classifyHistoricalFinding(item: ClassifiedFindingInput): {
  classification: CredentialClassification;
  rationale: string;
  blockingPublish: boolean;
} {
  if (item.source === 'runtime_artifact') {
    return {
      classification: 'ACTIVE_CREDENTIAL',
      rationale: 'Padrão sensível encontrado em artefato local de runtime/log/WAL.',
      blockingPublish: true
    };
  }
  if (item.ruleId === 'historical-removed-literal-credential') {
    return {
      classification: 'SYNTHETIC',
      rationale: 'Credencial literal sintética removida no HEAD atual, porém preservada em commits anteriores.',
      blockingPublish: true
    };
  }
  if (item.file.includes('fixtures/') && item.ruleId === 'generic-api-key') {
    return {
      classification: 'FIXTURE',
      rationale: 'String sintética estrutural (ex.: Idempotency-Key) em arquivo de fixture JSON.',
      blockingPublish: false
    };
  }
  if (
    item.file.startsWith('tests/') &&
    item.ruleId === 'generic-api-key' &&
    !item.stillInHead
  ) {
    return {
      classification: 'FALSE_POSITIVE',
      rationale: 'String sintética de idempotencyKey em teste de integração, já substituída no HEAD atual.',
      blockingPublish: false
    };
  }
  if (
    (item.file.includes('token_test.go') || item.file.includes('harness_test.go')) &&
    item.ruleId === 'generic-api-key'
  ) {
    return {
      classification: 'SYNTHETIC',
      rationale: 'Chave sintética HMAC HS256 de teste/integração registrada em histórico de commits.',
      blockingPublish: true
    };
  }
  if (item.file.endsWith('.env.example') || item.file.endsWith('env.template')) {
    return {
      classification: 'PLACEHOLDER',
      rationale: 'Template de configuração sem credencial operacional ativa.',
      blockingPublish: false
    };
  }
  return {
    classification: 'UNVERIFIABLE',
    rationale: 'Ocorrência requer revisão manual sem exposição de valor.',
    blockingPublish: true
  };
}

export function computeHistoricalGateStatus(params: {
  gitleaksAvailable: boolean;
  workingTreeClean: boolean;
  classifications: CredentialClassification[];
  inHeadCount: number;
}): {
  gateStatus: HistoricalSecretGateStatus;
  fullHistoryClean: boolean;
} {
  if (!params.gitleaksAvailable) {
    return { gateStatus: 'BLOCKED_UNVERIFIED_HISTORY', fullHistoryClean: false };
  }
  if (params.classifications.length === 0 && params.workingTreeClean) {
    return { gateStatus: 'CLEAN', fullHistoryClean: true };
  }
  if (
    params.classifications.includes('ACTIVE_CREDENTIAL') ||
    params.classifications.includes('SYNTHETIC') ||
    params.classifications.includes('UNVERIFIABLE')
  ) {
    return { gateStatus: 'BLOCKED_HISTORICAL_SECRET', fullHistoryClean: false };
  }
  if (params.classifications.includes('REVOKED_CREDENTIAL') || params.inHeadCount > 0) {
    return { gateStatus: 'ROTATION_REQUIRED', fullHistoryClean: false };
  }
  return { gateStatus: 'REVIEW_REQUIRED', fullHistoryClean: false };
}
