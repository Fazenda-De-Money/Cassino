import { describe, expect, it } from 'vitest';
import {
  assertValidTransition,
  canTransition,
  InvalidStateTransitionError,
  PAYMENT_STATES,
  TERMINAL_STATES
} from '../../src/payments/state-machine.js';

describe('Payment State Machine', () => {
  it('define exatamente os 8 estados exigidos', () => {
    expect(PAYMENT_STATES).toEqual([
      'CREATED',
      'PENDING',
      'PROCESSING',
      'CONFIRMED',
      'FAILED',
      'CANCELLED',
      'REVERSED',
      'RECONCILIATION_REQUIRED'
    ]);
  });

  it('permite transições válidas do ciclo de pagamento', () => {
    expect(canTransition('CREATED', 'PENDING')).toBe(true);
    expect(canTransition('PENDING', 'PROCESSING')).toBe(true);
    expect(canTransition('PROCESSING', 'CONFIRMED')).toBe(true);
    expect(canTransition('CONFIRMED', 'REVERSED')).toBe(true);
    expect(canTransition('PROCESSING', 'RECONCILIATION_REQUIRED')).toBe(true);
    expect(canTransition('RECONCILIATION_REQUIRED', 'CONFIRMED')).toBe(true);
  });

  it('rejeita transições ilegais e auto-transições', () => {
    expect(() => assertValidTransition('CREATED', 'CREATED')).toThrow(InvalidStateTransitionError);
    expect(() => assertValidTransition('CREATED', 'REVERSED')).toThrow(InvalidStateTransitionError);

    for (const terminal of TERMINAL_STATES) {
      for (const target of PAYMENT_STATES) {
        if (target === 'RECONCILIATION_REQUIRED') {
          expect(canTransition(terminal, target)).toBe(true);
        } else {
          expect(canTransition(terminal, target)).toBe(false);
        }
      }
    }
  });
});
