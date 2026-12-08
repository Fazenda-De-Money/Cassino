/** Contrato JSON entre o BFF do Aviador Esmeralda (/api/aviador/*) e o navegador. */

export type AviadorResolution = "MANUAL_CASHOUT" | "AUTO_CASHOUT" | "CRASHED";

/** Projeção de um voo: sem session_id, token ou outcome bruto; o ponto de queda só vem depois do fim. */
export interface AviadorRoundView {
  roundId: string;
  /** Estado da saga no motor: IN_FLIGHT, SETTLED, RECONCILIATION_REQUIRED… */
  state: string;
  stakeMinor: number;
  payoutMinor: number;
  curve: string;
  growthPerMs: number;
  minCashoutX100: number;
  startedAtUnixMs: number;
  serverNowUnixMs: number;
  elapsedMs: number;
  currentX100: number;
  autoCashoutX100: number | null;
  resolution: AviadorResolution | null;
  cashoutX100: number | null;
  resolvedAtMs: number | null;
  crashX100: number | null;
  crashAtMs: number | null;
  fairness: {
    modelVersion: string;
    serverSeedHash: string;
    clientSeed: string;
    nonce: number;
    outcomeIntegrityHash: string | null;
  };
}

export interface AviadorState {
  limits: {
    minStakeMinor: number;
    maxStakeMinor: number;
    minCashoutX100: number;
    maxCashoutX100: number;
  };
  seed: { serverSeedHash: string; clientSeed: string };
  activeRound: AviadorRoundView | null;
}

export interface AviadorSeedReveal {
  revealedServerSeed: string;
  /** Hash publicado antes dos voos feitos com a semente revelada. */
  revealedServerSeedHash: string;
  next: { serverSeedHash: string; clientSeed: string };
}
