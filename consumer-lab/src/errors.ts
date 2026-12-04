/**
 * Erros tipados e clonagem/congelamento defensivo para garantir imutabilidade da entrada.
 */

export const ConsumerErrorCode = {
  SCHEMA_VIOLATION: "SCHEMA_VIOLATION",
  UNKNOWN_FIELD: "UNKNOWN_FIELD",
  UNKNOWN_OP: "UNKNOWN_OP",
  DUPLICATE_KEY: "DUPLICATE_KEY",
  DUPLICATE_OP: "DUPLICATE_OP",
  SEQUENCE_ERROR: "SEQUENCE_ERROR",
  INCOMPLETE_BOOK: "INCOMPLETE_BOOK",
  SECRET_LEAK: "SECRET_LEAK",
  NUMERIC_SAFETY: "NUMERIC_SAFETY",
  INCOMPATIBLE_VERSION: "INCOMPATIBLE_VERSION",
  SPEC_DIGEST_MISMATCH: "SPEC_DIGEST_MISMATCH",
  OUTCOME_DIVERGENCE: "OUTCOME_DIVERGENCE",
  PAYOUT_MISMATCH: "PAYOUT_MISMATCH",
  SEMANTIC_VIOLATION: "SEMANTIC_VIOLATION",
  INVALID_TRANSITION: "INVALID_TRANSITION",
  REPLAY_NOT_ALLOWED: "REPLAY_NOT_ALLOWED",
  RENDERER_ERROR: "RENDERER_ERROR",
  CANCELLED: "CANCELLED",
  DISPOSED: "DISPOSED",
  UNSUPPORTED_MODEL: "UNSUPPORTED_MODEL",
} as const;

export type ConsumerErrorCode = (typeof ConsumerErrorCode)[keyof typeof ConsumerErrorCode];

export interface ValidationIssue {
  readonly code: ConsumerErrorCode;
  readonly path: string;
  readonly message: string;
}

export type ValidationResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: ConsumerError };

export class ConsumerError extends Error {
  readonly code: ConsumerErrorCode;
  readonly issues: readonly ValidationIssue[];

  constructor(
    code: ConsumerErrorCode,
    message: string,
    issues: readonly ValidationIssue[] = [{ code, path: "$", message }],
  ) {
    super(`${code}: ${message}`);
    this.name = "ConsumerError";
    this.code = code;
    this.issues = Object.freeze([...issues]);
  }
}

export function failValidation<T>(
  code: ConsumerErrorCode,
  message: string,
  path = "$",
  extraIssues?: readonly ValidationIssue[],
): ValidationResult<T> {
  const issues = extraIssues && extraIssues.length > 0 ? extraIssues : [{ code, path, message }];
  return { ok: false, error: new ConsumerError(code, message, issues) };
}

/**
 * Cria cópia profunda imutável (Object.freeze recursivo) sem modificar o objeto original.
 * Evita prototype pollution copiando apenas propriedades enumeráveis próprias via Object.create/defineProperty.
 */
export function deepFreezeClone<T>(value: T): Readonly<T> {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    const items = value.map((item) => deepFreezeClone(item));
    return Object.freeze(items) as unknown as Readonly<T>;
  }
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      throw new ConsumerError(ConsumerErrorCode.SECRET_LEAK, `chave perigosa bloqueada: ${key}`);
    }
    const rawVal = (value as Record<string, unknown>)[key];
    out[key] = deepFreezeClone(rawVal);
  }
  return Object.freeze(out) as Readonly<T>;
}
