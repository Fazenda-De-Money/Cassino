import { CANONICAL_OP_COUNT, CANONICAL_OP_ORDER } from "./constants.ts";
import { ConsumerError, ConsumerErrorCode, deepFreezeClone } from "./errors.ts";
import type { Clock, TimerHandle } from "./clock.ts";
import type {
  AuthoritativeSummary,
  EventBook,
  HighlightOutcomeOp,
  MotionStartOp,
  OpKind,
  PayoutBannerOp,
  RevealResultOp,
  RoundCompleteOp,
  StagePrepareOp,
} from "./types.ts";

export interface MotionDispatchPayload {
  readonly op: Readonly<MotionStartOp>;
  readonly effectiveDurationMs: number;
  readonly reducedMotionApplied: boolean;
}

export interface PayoutBannerViewModel {
  readonly op: Readonly<PayoutBannerOp>;
  readonly stakeDisplay: string;
  readonly payoutDisplay: string;
  readonly multiplierRational: string;
  readonly won: boolean;
  readonly neutralEducationalSummary: string;
  readonly noNearMissEnforced: true;
  readonly noAutoplayEnforced: true;
}

export interface OpDispatchTarget {
  onStagePrepare(op: Readonly<StagePrepareOp>, book: Readonly<EventBook>): Promise<void> | void;
  onMotionStart(ctx: Readonly<MotionDispatchPayload>, book: Readonly<EventBook>): Promise<void> | void;
  onRevealResult(op: Readonly<RevealResultOp>, book: Readonly<EventBook>): Promise<void> | void;
  onHighlightOutcome(op: Readonly<HighlightOutcomeOp>, book: Readonly<EventBook>): Promise<void> | void;
  onPayoutBanner(vm: Readonly<PayoutBannerViewModel>, book: Readonly<EventBook>): Promise<void> | void;
  onRoundComplete(
    op: Readonly<RoundCompleteOp>,
    summary: Readonly<AuthoritativeSummary>,
    book: Readonly<EventBook>,
  ): Promise<void> | void;
}

export interface WaitMotionControls {
  readonly clock: Clock;
  readonly reducedMotion: boolean;
  readonly waitMotion: (durationMs: number, op: Readonly<MotionStartOp>) => Promise<void>;
  readonly onPhase?: (phase: "PREPARING" | "PLAYING" | "REVEALING" | "COMPLETED") => void;
  readonly shouldStop?: () => boolean;
}

export interface DispatchReport {
  readonly bookId: string;
  readonly roundId: string;
  readonly opsExecuted: readonly OpKind[];
  readonly revealExecuted: boolean;
  readonly authoritativeSummary: Readonly<AuthoritativeSummary>;
}

/**
 * Formata valor inteiro FCRED (minor units base 100) usando BigInt exato, sem floats.
 */
export function formatFcredMinor(minorUnits: number): string {
  const value = BigInt(minorUnits);
  const whole = value / 100n;
  const cents = (value % 100n).toString().padStart(2, "0");
  return `${whole}.${cents} FCRED`;
}

export function buildNeutralPayoutBannerViewModel(
  op: Readonly<PayoutBannerOp>,
  summary: Readonly<AuthoritativeSummary>,
): Readonly<PayoutBannerViewModel> {
  const stakeDisplay = formatFcredMinor(op.stake_minor);
  const payoutDisplay = formatFcredMinor(op.payout_minor);
  const summaryText = summary.won
    ? `Resultado educacional ${summary.value}: retorno de ${payoutDisplay} (${op.multiplier_rational}) sobre entrada de ${stakeDisplay}.`
    : `Resultado educacional ${summary.value}: sem retorno nesta simulacao sobre entrada de ${stakeDisplay}.`;

  return deepFreezeClone({
    op,
    stakeDisplay,
    payoutDisplay,
    multiplierRational: op.multiplier_rational,
    won: summary.won,
    neutralEducationalSummary: summaryText,
    noNearMissEnforced: true as const,
    noAutoplayEnforced: true as const,
  });
}

export function computeEffectiveMotionDuration(
  op: Readonly<MotionStartOp>,
  reducedMotion: boolean,
): number {
  if (!reducedMotion) {
    return op.target_duration_ms;
  }
  return op.reduced_motion_action === "skip" ? 0 : Math.min(op.target_duration_ms, 1);
}

/**
 * Espera simples baseada em Clock com cancelamento limpo para uso direto ou pelo PresentationConsumer.
 */
export function waitClockDuration(clock: Clock, durationMs: number, isStopped?: () => boolean): Promise<void> {
  if (durationMs <= 0 || isStopped?.()) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    let handle: TimerHandle | undefined;
    handle = clock.schedule(durationMs, () => {
      handle = undefined;
      resolve();
    });
    if (isStopped?.()) {
      handle.cancel();
      resolve();
    }
  });
}

/**
 * Dispatcher estrito das 6 VisualOps congeladas. Não inventa operações, não calcula resultados
 * e garante imutabilidade e não duplicação de seq/kind.
 */
export class VisualOpDispatcher {
  async dispatch(
    book: Readonly<EventBook>,
    target: OpDispatchTarget,
    controls: WaitMotionControls,
  ): Promise<DispatchReport> {
    if (book.ops.length !== CANONICAL_OP_COUNT) {
      throw new ConsumerError(
        ConsumerErrorCode.INCOMPLETE_BOOK,
        `dispatcher exige exatamente ${CANONICAL_OP_COUNT} ops canonicas`,
      );
    }

    const executed: OpKind[] = [];
    const seenSeq = new Set<number>();
    const seenKinds = new Set<OpKind>();
    let revealExecuted = false;

    for (let i = 0; i < book.ops.length; i++) {
      if (controls.shouldStop?.()) {
        break;
      }
      const op = deepFreezeClone(book.ops[i]!);
      if (seenSeq.has(op.seq) || op.seq !== i) {
        throw new ConsumerError(ConsumerErrorCode.SEQUENCE_ERROR, `seq invalido/duplicado ${op.seq}`);
      }
      if (seenKinds.has(op.kind)) {
        throw new ConsumerError(ConsumerErrorCode.DUPLICATE_OP, `kind duplicado ${op.kind}`);
      }
      if (op.kind !== CANONICAL_OP_ORDER[i]) {
        throw new ConsumerError(
          ConsumerErrorCode.SEQUENCE_ERROR,
          `ordem invalida: esperado ${CANONICAL_OP_ORDER[i]}, recebido ${op.kind}`,
        );
      }
      seenSeq.add(op.seq);
      seenKinds.add(op.kind);

      switch (op.kind) {
        case "stage_prepare": {
          controls.onPhase?.("PREPARING");
          await target.onStagePrepare(op, book);
          executed.push(op.kind);
          break;
        }
        case "motion_start": {
          controls.onPhase?.("PLAYING");
          const effectiveDurationMs = computeEffectiveMotionDuration(op, controls.reducedMotion);
          await target.onMotionStart(
            deepFreezeClone({
              op,
              effectiveDurationMs,
              reducedMotionApplied: controls.reducedMotion,
            }),
            book,
          );
          if (!controls.shouldStop?.()) {
            await controls.waitMotion(effectiveDurationMs, op);
          }
          executed.push(op.kind);
          break;
        }
        case "reveal_result": {
          controls.onPhase?.("REVEALING");
          await target.onRevealResult(op, book);
          revealExecuted = true;
          executed.push(op.kind);
          break;
        }
        case "highlight_outcome": {
          await target.onHighlightOutcome(op, book);
          executed.push(op.kind);
          break;
        }
        case "payout_banner": {
          const vm = buildNeutralPayoutBannerViewModel(op, book.authoritative_summary);
          await target.onPayoutBanner(vm, book);
          executed.push(op.kind);
          break;
        }
        case "round_complete": {
          await target.onRoundComplete(op, book.authoritative_summary, book);
          controls.onPhase?.("COMPLETED");
          executed.push(op.kind);
          break;
        }
        default: {
          const exhaustive: never = op;
          throw new ConsumerError(ConsumerErrorCode.UNKNOWN_OP, `op nao autorizada: ${String(exhaustive)}`);
        }
      }
    }

    return deepFreezeClone({
      bookId: book.book_id,
      roundId: book.authoritative_summary.round_id,
      opsExecuted: executed,
      revealExecuted,
      authoritativeSummary: book.authoritative_summary,
    });
  }
}
