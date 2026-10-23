import { describe, expect, it } from 'vitest';
import {
  assertNoRealMoneyCurrency,
  assertNonMonetaryLedgerUnit,
  assertNotRewardPoints,
  CREDIT_UNIT_REGISTRY,
  resolveFinancialCoreCurrency
} from '../../src/payments/credit-unit.js';

describe('Padronização de Créditos Experimentais', () => {
  it('classifica corretamente créditos de ledger versus pontos PTS', () => {
    expect(CREDIT_UNIT_REGISTRY.FCRED?.classification).toBe('FICTIONAL_LEDGER_CREDIT');
    expect(CREDIT_UNIT_REGISTRY.FCT?.classification).toBe('FICTIONAL_LEDGER_CREDIT');
    expect(CREDIT_UNIT_REGISTRY.VCR?.classification).toBe('FICTIONAL_LEDGER_CREDIT');
    expect(CREDIT_UNIT_REGISTRY.PTS?.classification).toBe('NON_FINANCIAL_REWARD_POINT');
  });

  it('bloqueia moedas reais e pontos de recompensa no ledger financeiro', () => {
    for (const fiat of ['BRL', 'USD', 'EUR', 'GBP', 'USDT']) {
      expect(() => assertNoRealMoneyCurrency(fiat)).toThrow(/proibida/i);
      expect(() => assertNonMonetaryLedgerUnit(fiat)).toThrow(/proibida/i);
    }
    expect(() => assertNotRewardPoints('PTS')).toThrow(/Mistura proibida/i);
    expect(() => assertNonMonetaryLedgerUnit('PTS')).toThrow(/Mistura proibida/i);
  });

  it('resolve explicitamente moeda canônica FCRED para o Financial Core sem aceitar conversão real', () => {
    expect(resolveFinancialCoreCurrency('FCT', 'FCRED')).toBe('FCRED');
    expect(resolveFinancialCoreCurrency('VCR', 'FCRED')).toBe('FCRED');
    expect(() => resolveFinancialCoreCurrency('FCT', 'FCT')).toThrow(/exige moeda canônica 'FCRED'/i);
  });
});
