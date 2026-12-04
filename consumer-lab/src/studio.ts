import { FORBIDDEN_JSON_KEYS, MODEL_PROFILES } from "./constants.ts";
import {
  ConsumerError,
  ConsumerErrorCode,
  deepFreezeClone,
  failValidation,
} from "./errors.ts";
import type { ValidationResult } from "./errors.ts";
import type { ModelId } from "./types.ts";

export const VerificationStatus = {
  VERIFIED: "VERIFIED",
  PARTIAL: "PARTIAL",
  INCOMPATIBLE: "INCOMPATIBLE",
  UNAVAILABLE: "UNAVAILABLE",
} as const;

export type VerificationStatus = (typeof VerificationStatus)[keyof typeof VerificationStatus];

export const HASH_INTEGRITY_DISCLAIMER =
  "Integridade de hash e replay confirmam apenas correspondencia deterministica dos bytes/campos registrados; nao certificam imparcialidade matematica nem seguranca criptografica do RNG.";

export const STATISTICAL_CONVERGENCE_DISCLAIMER =
  "Convergencia estatistica em simulacoes (qui-quadrado, IC, variancia) detecta desvios grosseiros, mas NAO equivale a certificacao formal de seguranca criptografica do RNG.";

export interface IndependentVerificationReport {
  readonly valid: boolean;
  readonly seed_commitment_match: boolean;
  readonly model_digest_match: boolean;
  readonly draws_match: boolean;
  readonly outcome_match: boolean;
  readonly payout_match: boolean;
  readonly error?: string;
}

export interface VerificationEvidenceInput {
  readonly serviceUnavailable?: boolean;
  readonly modelId?: string;
  readonly specDigest?: string;
  readonly expectedSchemaVersion?: string;
  readonly report?: IndependentVerificationReport | null;
  readonly hasSeedCommitment?: boolean;
  readonly hasRevealedSeedAfterRotation?: boolean;
  readonly hasRoundReceipt?: boolean;
}

export interface VerificationAssessment {
  readonly status: VerificationStatus;
  readonly canShowVerifiedBadge: boolean;
  readonly missingEvidence: readonly string[];
  readonly reasons: readonly string[];
  readonly hashIntegrityDisclaimer: string;
}

export interface SimulationModelResult {
  readonly model_id: string;
  readonly version: string;
  readonly mode: string;
  readonly sample_size: number;
  readonly theoretical_rtp: number;
  readonly observed_rtp: number;
  readonly observed_variance: number;
  readonly observed_std: number;
  readonly analysis_limitations: readonly string[];
  readonly certification_disclaimer: string;
}

export interface SimulationExperimentReport {
  readonly run_metadata: {
    readonly experiment_id: string;
    readonly generated_at_utc: string;
    readonly seed: number;
    readonly total_samples_processed: number;
    readonly disclaimer: string;
  };
  readonly results: readonly SimulationModelResult[];
}

export interface StudioReportView {
  readonly report: Readonly<SimulationExperimentReport>;
  readonly statisticalDisclaimer: string;
  readonly readOnly: true;
}

function scanStudioSecrets(value: unknown, path = "$"): void {
  if (value === null || value === undefined || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      scanStudioSecrets(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const key of Object.keys(value)) {
    const norm = key.trim().toLowerCase();
    if (FORBIDDEN_JSON_KEYS.has(norm) || norm === "server_seed_hex") {
      throw new ConsumerError(ConsumerErrorCode.SECRET_LEAK, `campo sensivel proibido em leitura de Estudio: ${path}.${key}`);
    }
    scanStudioSecrets((value as Record<string, unknown>)[key], `${path}.${key}`);
  }
}

export function assertLoopbackStudioUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, `URL invalida para simservice: ${rawUrl}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ConsumerError(ConsumerErrorCode.SECRET_LEAK, `protocolo proibido para simservice: ${parsed.protocol}`);
  }
  if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost" && parsed.hostname !== "[::1]") {
    throw new ConsumerError(
      ConsumerErrorCode.SECRET_LEAK,
      `simservice somente-leitura restrito a loopback (proibido host ${parsed.hostname})`,
    );
  }
  return parsed;
}

/**
 * Avalia evidências de verificação distinguindo estritamente VERIFIED, PARTIAL, INCOMPATIBLE e UNAVAILABLE.
 * Fail-closed: nunca retorna VERIFIED se faltar qualquer evidência obrigatória.
 */
export function evaluateVerificationEvidence(input: VerificationEvidenceInput): VerificationAssessment {
  const missing: string[] = [];

  if (input.serviceUnavailable || !input.report) {
    if (!input.report) {
      missing.push("verification_report");
    }
    return deepFreezeClone({
      status: VerificationStatus.UNAVAILABLE,
      canShowVerifiedBadge: false,
      missingEvidence: missing.length > 0 ? missing : ["simservice_reachable"],
      reasons: [input.serviceUnavailable ? "servico de verificacao indisponivel" : "relatorio de verificacao ausente"],
      hashIntegrityDisclaimer: HASH_INTEGRITY_DISCLAIMER,
    });
  }

  if (input.expectedSchemaVersion !== undefined && input.expectedSchemaVersion !== "event-book-v1") {
    return deepFreezeClone({
      status: VerificationStatus.INCOMPATIBLE,
      canShowVerifiedBadge: false,
      missingEvidence: [],
      reasons: [`versao de contrato incompativel: ${input.expectedSchemaVersion}`],
      hashIntegrityDisclaimer: HASH_INTEGRITY_DISCLAIMER,
    });
  }

  if (input.modelId !== undefined) {
    const profile = MODEL_PROFILES[input.modelId as ModelId];
    if (!profile) {
      return deepFreezeClone({
        status: VerificationStatus.INCOMPATIBLE,
        canShowVerifiedBadge: false,
        missingEvidence: [],
        reasons: [`modelo desconhecido/nao congelado: ${input.modelId}`],
        hashIntegrityDisclaimer: HASH_INTEGRITY_DISCLAIMER,
      });
    }
    if (input.specDigest !== undefined && input.specDigest !== profile.specDigest) {
      return deepFreezeClone({
        status: VerificationStatus.INCOMPATIBLE,
        canShowVerifiedBadge: false,
        missingEvidence: [],
        reasons: ["spec_digest divergente do catalogo congelado V1"],
        hashIntegrityDisclaimer: HASH_INTEGRITY_DISCLAIMER,
      });
    }
  }

  const r = input.report;
  const mismatchReasons: string[] = [];
  const flagChecks: readonly (readonly [keyof IndependentVerificationReport, boolean])[] = [
    ["valid", r.valid === true],
    ["seed_commitment_match", r.seed_commitment_match === true],
    ["model_digest_match", r.model_digest_match === true],
    ["draws_match", r.draws_match === true],
    ["outcome_match", r.outcome_match === true],
    ["payout_match", r.payout_match === true],
  ];
  for (const [name, ok] of flagChecks) {
    if (!ok) {
      mismatchReasons.push(`${String(name)}=false`);
    }
  }
  if (r.error) {
    mismatchReasons.push(r.error);
  }
  if (mismatchReasons.length > 0) {
    return deepFreezeClone({
      status: VerificationStatus.INCOMPATIBLE,
      canShowVerifiedBadge: false,
      missingEvidence: [],
      reasons: mismatchReasons,
      hashIntegrityDisclaimer: HASH_INTEGRITY_DISCLAIMER,
    });
  }

  if (input.modelId === undefined || input.specDigest === undefined) {
    missing.push("model_spec_digest");
  }
  if (input.hasSeedCommitment !== true) missing.push("seed_commitment");
  if (input.hasRevealedSeedAfterRotation !== true) missing.push("revealed_server_seed_after_rotation");
  if (input.hasRoundReceipt !== true) missing.push("round_receipt");

  if (missing.length > 0) {
    return deepFreezeClone({
      status: VerificationStatus.PARTIAL,
      canShowVerifiedBadge: false,
      missingEvidence: missing,
      reasons: ["evidencias de auditoria incompletas"],
      hashIntegrityDisclaimer: HASH_INTEGRITY_DISCLAIMER,
    });
  }

  return deepFreezeClone({
    status: VerificationStatus.VERIFIED,
    canShowVerifiedBadge: true,
    missingEvidence: [],
    reasons: ["todas as evidencias publicas e hashes conferidos"],
    hashIntegrityDisclaimer: HASH_INTEGRITY_DISCLAIMER,
  });
}

export function parseSimulationReportReadOnly(raw: string | unknown): ValidationResult<StudioReportView> {
  let parsed: unknown;
  try {
    parsed = typeof raw === "string" ? (JSON.parse(raw) as unknown) : raw;
    scanStudioSecrets(parsed);
  } catch (err) {
    if (err instanceof ConsumerError) {
      return { ok: false, error: err };
    }
    return failValidation(ConsumerErrorCode.SCHEMA_VIOLATION, "relatorio de simulacao JSON invalido");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return failValidation(ConsumerErrorCode.SCHEMA_VIOLATION, "relatorio deve ser objeto JSON");
  }
  const obj = parsed as Partial<SimulationExperimentReport>;
  if (!obj.run_metadata || !Array.isArray(obj.results) || obj.results.length === 0) {
    return failValidation(ConsumerErrorCode.INCOMPLETE_BOOK, "relatorio sem run_metadata ou results");
  }
  if (
    typeof obj.run_metadata.experiment_id !== "string" ||
    typeof obj.run_metadata.disclaimer !== "string" ||
    obj.run_metadata.disclaimer.trim().length === 0
  ) {
    return failValidation(ConsumerErrorCode.SCHEMA_VIOLATION, "run_metadata sem experiment_id ou disclaimer");
  }
  for (const item of obj.results) {
    if (!item || typeof item.certification_disclaimer !== "string" || item.certification_disclaimer.trim().length === 0) {
      return failValidation(ConsumerErrorCode.SCHEMA_VIOLATION, "resultado sem certification_disclaimer");
    }
  }

  return {
    ok: true,
    value: deepFreezeClone({
      report: obj as SimulationExperimentReport,
      statisticalDisclaimer: STATISTICAL_CONVERGENCE_DISCLAIMER,
      readOnly: true as const,
    }),
  };
}

export interface StudioClientOptions {
  readonly baseUrl: string;
  readonly fetchImpl?: typeof fetch;
}

export function createStudioReadOnlyClient(options: StudioClientOptions) {
  const base = assertLoopbackStudioUrl(options.baseUrl);
  const fetcher = options.fetchImpl ?? globalThis.fetch;

  const getJson = async (relPath: string): Promise<ValidationResult<unknown>> => {
    try {
      const url = new URL(relPath, base);
      const res = await fetcher(url.toString(), { method: "GET" });
      if (!res.ok) {
        return failValidation(ConsumerErrorCode.RENDERER_ERROR, `HTTP ${res.status} em ${relPath}`);
      }
      const data: unknown = await res.json();
      scanStudioSecrets(data);
      return { ok: true, value: deepFreezeClone(data) };
    } catch (err) {
      if (err instanceof ConsumerError) {
        return { ok: false, error: err };
      }
      return failValidation(ConsumerErrorCode.RENDERER_ERROR, "simservice indisponivel");
    }
  };

  return {
    listModels: () => getJson("/v1/models"),
    getSimulation: async (experimentId: string): Promise<ValidationResult<StudioReportView>> => {
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(experimentId)) {
        return failValidation(ConsumerErrorCode.SCHEMA_VIOLATION, "experiment_id invalido");
      }
      const raw = await getJson(`/v1/simulations/${experimentId}`);
      return raw.ok ? parseSimulationReportReadOnly(raw.value) : raw;
    },
    evaluateVerification: evaluateVerificationEvidence,
  };
}
