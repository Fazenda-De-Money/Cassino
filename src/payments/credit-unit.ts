export type ExperimentalCreditUnit = 'FCRED' | 'FCT' | 'VCR' | 'VCRED';

export const EXPERIMENTAL_LEDGER_UNITS = new Set<string>(['FCRED', 'FCT', 'VCR', 'VCRED']);
export const REWARD_POINTS_UNITS = new Set<string>(['PTS']);
export const FORBIDDEN_REAL_CURRENCIES = new Set<string>([
  'BRL',
  'USD',
  'EUR',
  'GBP',
  'USDT',
  'USDC',
  'BTC',
  'ETH'
]);

export interface CreditUnitDescriptor {
  code: ExperimentalCreditUnit | 'PTS';
  ownerModule: string;
  classification: 'FICTIONAL_LEDGER_CREDIT' | 'NON_FINANCIAL_REWARD_POINT';
  minorScale: number;
  canonicalTarget: 'FCRED' | 'NONE_SEPARATED';
  convertibleToRealMoney: false;
  notes: string;
}

export const CREDIT_UNIT_REGISTRY: Record<string, CreditUnitDescriptor> = {
  FCRED: {
    code: 'FCRED',
    ownerModule: 'Financial Core (Terminal 1) & Game Engine (Terminal 2)',
    classification: 'FICTIONAL_LEDGER_CREDIT',
    minorScale: 100,
    canonicalTarget: 'FCRED',
    convertibleToRealMoney: false,
    notes: 'Unidade canônica de ledger double-entry em inteiros int64 (minor units).'
  },
  FCT: {
    code: 'FCT',
    ownerModule: 'Payment Simulator & Legacy SQLite Ledger (Terminal 4)',
    classification: 'FICTIONAL_LEDGER_CREDIT',
    minorScale: 100,
    canonicalTarget: 'FCRED',
    convertibleToRealMoney: false,
    notes: 'Convenção experimental equivalente 1:1 nominal ao FCRED no simulador local; não sofre conversão cambial automática.'
  },
  VCR: {
    code: 'VCR',
    ownerModule: 'PAM & Backoffice (Terminal 3)',
    classification: 'FICTIONAL_LEDGER_CREDIT',
    minorScale: 100,
    canonicalTarget: 'FCRED',
    convertibleToRealMoney: false,
    notes: 'Convenção de exibição/carteira PAM mapeável apenas por contrato explícito para FCRED.'
  },
  VCRED: {
    code: 'VCRED',
    ownerModule: 'Documentação inicial Game Engine (Terminal 2)',
    classification: 'FICTIONAL_LEDGER_CREDIT',
    minorScale: 100,
    canonicalTarget: 'FCRED',
    convertibleToRealMoney: false,
    notes: 'Alias textual legado substituído por FCRED em api/openapi.yaml.'
  },
  PTS: {
    code: 'PTS',
    ownerModule: 'Sistema de Recompensas PAM (Terminal 3)',
    classification: 'NON_FINANCIAL_REWARD_POINT',
    minorScale: 1,
    canonicalTarget: 'NONE_SEPARATED',
    convertibleToRealMoney: false,
    notes: 'Pontos promocionais não financeiros; proibida conversão ou mistura com ledger.'
  }
};

export function assertNoRealMoneyCurrency(rawUnit: string): void {
  const normalized = rawUnit.trim().toUpperCase();
  if (FORBIDDEN_REAL_CURRENCIES.has(normalized)) {
    throw new Error(
      `Moeda real/fiduciária '${normalized}' proibida: CORE_ZERO opera exclusivamente com créditos fictícios.`
    );
  }
}

export function assertNotRewardPoints(rawUnit: string): void {
  const normalized = rawUnit.trim().toUpperCase();
  if (REWARD_POINTS_UNITS.has(normalized)) {
    throw new Error(
      `Mistura proibida: pontos de recompensa '${normalized}' não podem transitar no ledger financeiro nem em pagamentos.`
    );
  }
}

export function assertNonMonetaryLedgerUnit(rawUnit: string): ExperimentalCreditUnit {
  const normalized = rawUnit.trim().toUpperCase();
  assertNoRealMoneyCurrency(normalized);
  assertNotRewardPoints(normalized);
  if (!EXPERIMENTAL_LEDGER_UNITS.has(normalized)) {
    throw new Error(`Unidade não reconhecida para ledger experimental: '${rawUnit}'`);
  }
  return normalized as ExperimentalCreditUnit;
}

/**
 * Resolve o código de moeda exigido pelo contrato HTTP do Financial Core sem
 * alterar registros históricos nem aplicar taxa de conversão monetária.
 */
export function resolveFinancialCoreCurrency(
  operationUnit: string,
  configuredCurrency = 'FCRED'
): 'FCRED' {
  assertNonMonetaryLedgerUnit(operationUnit);
  const target = assertNonMonetaryLedgerUnit(configuredCurrency);
  if (target !== 'FCRED') {
    throw new Error(
      `Contrato integrado do Financial Core exige moeda canônica 'FCRED' (recebido '${target}')`
    );
  }
  return 'FCRED';
}
