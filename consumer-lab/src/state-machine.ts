import { ConsumerError, ConsumerErrorCode } from "./errors.ts";

/**
 * Estados internos do controlador de apresentação do consumidor.
 * Não alteram nem acrescentam novos estados ao contrato EventBook/VisualOp congelado.
 */
export const ConsumerState = {
  IDLE: "IDLE",
  VALIDATING: "VALIDATING",
  PREPARING: "PREPARING",
  PLAYING: "PLAYING",
  REVEALING: "REVEALING",
  COMPLETED: "COMPLETED",
  PAUSED: "PAUSED",
  INTERRUPTED: "INTERRUPTED",
  CANCELLED: "CANCELLED",
  ERROR: "ERROR",
} as const;

export type ConsumerState = (typeof ConsumerState)[keyof typeof ConsumerState];

export const TERMINAL_PRESENTATION_STATES: ReadonlySet<ConsumerState> = new Set([
  ConsumerState.COMPLETED,
  ConsumerState.INTERRUPTED,
  ConsumerState.CANCELLED,
  ConsumerState.ERROR,
]);

export const ALLOWED_TRANSITIONS: Readonly<Record<ConsumerState, readonly ConsumerState[]>> = {
  IDLE: [ConsumerState.VALIDATING, ConsumerState.PREPARING, ConsumerState.ERROR],
  VALIDATING: [ConsumerState.PREPARING, ConsumerState.CANCELLED, ConsumerState.ERROR],
  PREPARING: [
    ConsumerState.PLAYING,
    ConsumerState.REVEALING,
    ConsumerState.PAUSED,
    ConsumerState.INTERRUPTED,
    ConsumerState.CANCELLED,
    ConsumerState.ERROR,
  ],
  PLAYING: [
    ConsumerState.REVEALING,
    ConsumerState.PAUSED,
    ConsumerState.INTERRUPTED,
    ConsumerState.CANCELLED,
    ConsumerState.ERROR,
  ],
  REVEALING: [
    ConsumerState.COMPLETED,
    ConsumerState.PAUSED,
    ConsumerState.INTERRUPTED,
    ConsumerState.ERROR,
  ],
  PAUSED: [
    ConsumerState.PREPARING,
    ConsumerState.PLAYING,
    ConsumerState.REVEALING,
    ConsumerState.INTERRUPTED,
    ConsumerState.CANCELLED,
    ConsumerState.ERROR,
  ],
  COMPLETED: [ConsumerState.IDLE, ConsumerState.VALIDATING, ConsumerState.PREPARING, ConsumerState.ERROR],
  INTERRUPTED: [ConsumerState.IDLE, ConsumerState.VALIDATING, ConsumerState.PREPARING, ConsumerState.ERROR],
  CANCELLED: [ConsumerState.IDLE, ConsumerState.VALIDATING, ConsumerState.PREPARING, ConsumerState.ERROR],
  ERROR: [ConsumerState.IDLE, ConsumerState.VALIDATING],
};

export interface StateTransitionRecord {
  readonly from: ConsumerState;
  readonly to: ConsumerState;
  readonly reason: string;
  readonly timestampMs: number;
}

export type StateChangeListener = (record: StateTransitionRecord) => void;

export class PresentationStateController {
  private state: ConsumerState = ConsumerState.IDLE;
  private readonly history: StateTransitionRecord[] = [];
  private readonly listeners = new Set<StateChangeListener>();

  getState(): ConsumerState {
    return this.state;
  }

  getHistory(): readonly StateTransitionRecord[] {
    return [...this.history];
  }

  canTransition(next: ConsumerState): boolean {
    return ALLOWED_TRANSITIONS[this.state].includes(next);
  }

  transition(next: ConsumerState, reason: string, timestampMs = 0): StateTransitionRecord {
    if (!this.canTransition(next)) {
      throw new ConsumerError(
        ConsumerErrorCode.INVALID_TRANSITION,
        `transicao proibida: ${this.state} -> ${next} (${reason})`,
      );
    }
    const record: StateTransitionRecord = Object.freeze({
      from: this.state,
      to: next,
      reason,
      timestampMs,
    });
    this.state = next;
    this.history.push(record);
    for (const listener of [...this.listeners]) {
      listener(record);
    }
    return record;
  }

  assertState(...expected: readonly ConsumerState[]): void {
    if (!expected.includes(this.state)) {
      throw new ConsumerError(
        ConsumerErrorCode.INVALID_TRANSITION,
        `estado atual ${this.state} incompativel com [${expected.join(", ")}]`,
      );
    }
  }

  resetToIdle(reason = "reset_idle", timestampMs = 0): void {
    if (this.state === ConsumerState.IDLE) {
      return;
    }
    this.transition(ConsumerState.IDLE, reason, timestampMs);
  }

  subscribe(listener: StateChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  activeListenerCount(): number {
    return this.listeners.size;
  }

  clearListeners(): void {
    this.listeners.clear();
  }
}
