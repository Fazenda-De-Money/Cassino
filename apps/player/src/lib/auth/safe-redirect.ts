/** Restringe redirecionamentos pós-autenticação a rotas internas seguras do Player. */
export function resolveSafeRedirectPath(
  candidate: string | null | undefined,
  fallback = "/wallet",
): string {
  if (!candidate) return fallback;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("/login") || lower.includes("://") || lower.startsWith("/javascript:")) {
    return fallback;
  }
  return trimmed;
}
