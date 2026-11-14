export interface VerificationRoundSummary {
  round_id: string;
  session_id: string;
  player_id: string;
  model_id: string;
  model_version: string;
  model_spec_digest: string;
  state: "CREATED" | "RESERVED" | "OUTCOME_GENERATED" | "SETTLED" | "CANCELLED" | "RECONCILIATION_REQUIRED";
  stake: number;
  payout: number;
  bet_params: Record<string, unknown>;
  server_seed_hash?: string;
  client_seed?: string;
  nonce?: number;
  outcome?: {
    label: string;
    value: string | number;
    won: boolean;
    multiplier_num: number;
    multiplier_den: number;
  };
  outcome_integrity_hash?: string;
  created_at_utc: string;
  updated_at_utc: string;
}

export interface VerificationResultSummary {
  valid: boolean;
  seed_commitment_match: boolean;
  model_digest_match: boolean;
  draws_match: boolean;
  outcome_match: boolean;
  payout_match: boolean;
  error?: string;
}

const ACTIVE_UNREVEALED_STATES = new Set(["CREATED", "RESERVED", "OUTCOME_GENERATED"]);

export function canVerifyPostRotation(state: VerificationRoundSummary["state"]): boolean {
  return !ACTIVE_UNREVEALED_STATES.has(state);
}

export function sanitizeVerificationEvidence(
  round: VerificationRoundSummary & Record<string, unknown>,
  verification?: VerificationResultSummary | null,
) {
  return {
    schema: "CORE_ZERO_VERIFICATION_EVIDENCE_09C",
    exported_at_utc: new Date().toISOString(),
    experimental_only: true,
    currency: "FCRED",
    round: {
      round_id: round.round_id,
      session_id: round.session_id,
      player_id: round.player_id,
      model_id: round.model_id,
      model_version: round.model_version,
      model_spec_digest: round.model_spec_digest,
      state: round.state,
      stake: round.stake,
      payout: round.payout,
      bet_params: round.bet_params,
      server_seed_hash: round.server_seed_hash ?? null,
      client_seed: round.client_seed ?? null,
      nonce: round.nonce ?? null,
      outcome: round.outcome ?? null,
      outcome_integrity_hash: round.outcome_integrity_hash ?? null,
      created_at_utc: round.created_at_utc,
      updated_at_utc: round.updated_at_utc,
    },
    verification: verification ?? null,
  };
}

export function serializeVerificationEvidenceCsv(
  round: VerificationRoundSummary & Record<string, unknown>,
  verification?: VerificationResultSummary | null,
): string {
  const sanitized = sanitizeVerificationEvidence(round, verification).round;
  const header = [
    "round_id",
    "model_id",
    "model_version",
    "model_spec_digest",
    "state",
    "nonce",
    "stake",
    "payout",
    "server_seed_hash",
    "client_seed",
    "outcome_integrity_hash",
    "verification_valid",
  ].join(",");

  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const row = [
    esc(sanitized.round_id),
    esc(sanitized.model_id),
    esc(sanitized.model_version),
    esc(sanitized.model_spec_digest),
    esc(sanitized.state),
    sanitized.nonce ?? "",
    sanitized.stake,
    sanitized.payout,
    esc(sanitized.server_seed_hash),
    esc(sanitized.client_seed),
    esc(sanitized.outcome_integrity_hash),
    verification ? String(verification.valid) : "NOT_RUN",
  ].join(",");

  return `${header}\n${row}\n`;
}

export async function previewSha256Hex(rawHexOrText: string): Promise<string | null> {
  if (typeof globalThis.crypto === "undefined" || !globalThis.crypto.subtle) return null;
  const trimmed = rawHexOrText.trim();
  if (!trimmed) return null;
  const bytes = new TextEncoder().encode(trimmed);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
