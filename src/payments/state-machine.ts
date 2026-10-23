export const PAYMENT_STATES = [
  'CREATED',
  'PENDING',
  'PROCESSING',
  'CONFIRMED',
  'FAILED',
  'CANCELLED',
  'REVERSED',
  'RECONCILIATION_REQUIRED'
] as const;

export type PaymentState = (typeof PAYMENT_STATES)[number];

const ALLOWED_TRANSITIONS: Record<PaymentState, readonly PaymentState[]> = {
  CREATED: ['PENDING', 'PROCESSING', 'CONFIRMED', 'FAILED', 'CANCELLED', 'RECONCILIATION_REQUIRED'],
  PENDING: ['PROCESSING', 'CONFIRMED', 'FAILED', 'CANCELLED', 'RECONCILIATION_REQUIRED'],
  PROCESSING: ['CONFIRMED', 'FAILED', 'RECONCILIATION_REQUIRED'],
  CONFIRMED: ['REVERSED', 'RECONCILIATION_REQUIRED'],
  FAILED: ['RECONCILIATION_REQUIRED'],
  CANCELLED: ['RECONCILIATION_REQUIRED'],
  REVERSED: ['RECONCILIATION_REQUIRED'],
  RECONCILIATION_REQUIRED: ['CONFIRMED', 'FAILED', 'REVERSED', 'CANCELLED']
};

export const TERMINAL_STATES = new Set<PaymentState>(['FAILED', 'CANCELLED', 'REVERSED']);

export class InvalidStateTransitionError extends Error {
  readonly code = 'INVALID_STATE_TRANSITION';
  constructor(
    public readonly fromState: PaymentState,
    public readonly toState: PaymentState
  ) {
    super(`Transição de estado inválida: '${fromState}' -> '${toState}'`);
    this.name = 'InvalidStateTransitionError';
  }
}

export function canTransition(fromState: PaymentState, toState: PaymentState): boolean {
  if (fromState === toState) {
    return false;
  }
  return ALLOWED_TRANSITIONS[fromState].includes(toState);
}

export function assertValidTransition(fromState: PaymentState, toState: PaymentState): void {
  if (!canTransition(fromState, toState)) {
    throw new InvalidStateTransitionError(fromState, toState);
  }
}
