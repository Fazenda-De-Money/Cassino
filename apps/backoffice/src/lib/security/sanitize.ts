const DANGEROUS_HTML_RE = /<\s*\/?\s*(script|iframe|object|embed|svg|img|style|link|meta)|on\w+\s*=|javascript\s*:/i;
const REAL_CPF_RE = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/;
const REAL_SSN_RE = /\b\d{3}-\d{2}-\d{4}\b/;
const SYNTHETIC_DOC_RE = /^SYN-ID-[A-Z0-9-]{4,24}$/;

export function containsXssPayload(value: string): boolean {
  return DANGEROUS_HTML_RE.test(value);
}

export function assertSafeText(value: string, fieldName: string): string {
  const trimmed = value.trim();
  if (containsXssPayload(trimmed)) {
    throw new Error(`UNSAFE_INPUT_${fieldName.toUpperCase()}`);
  }
  return trimmed;
}

export function validateSyntheticKycRef(ref: string): { ok: boolean; reason?: string } {
  const clean = ref.trim().toUpperCase();
  if (REAL_CPF_RE.test(clean) || REAL_SSN_RE.test(clean)) {
    return {
      ok: false,
      reason: "Documentos pessoais reais (CPF/SSN) são proibidos no ambiente experimental.",
    };
  }
  if (!SYNTHETIC_DOC_RE.test(clean)) {
    return {
      ok: false,
      reason: "Referência KYC deve usar exclusivamente o formato sintético SYN-ID-XXXX.",
    };
  }
  return { ok: true };
}

export function validateEthicalRewardRule(text: string): { ok: boolean; reason?: string } {
  const normalized = text.toLowerCase();
  const forbiddenPatterns = [
    /loss[\s_-]*recovery/i,
    /recupera[cç][aã]o\s+de\s+perdas/i,
    /chasing\s+losses/i,
    /vulnerable|vulner[aá]vel|vulneraveis/i,
    /net[\s_-]*loss/i,
    /cash[\s_-]*convert|real[\s_-]*money|withdraw[\s_-]*cash/i,
  ];
  for (const pat of forbiddenPatterns) {
    if (pat.test(normalized)) {
      return {
        ok: false,
        reason:
          "ETHICAL_GUARDRAIL_VIOLATION: Regras voltadas à recuperação de perdas, usuários vulneráveis ou conversão monetária são proibidas.",
      };
    }
  }
  return { ok: true };
}
