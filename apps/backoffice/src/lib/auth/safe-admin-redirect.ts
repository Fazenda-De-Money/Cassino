/**
 * Valida redirecionamento interno pós-login administrativo.
 * Aceita apenas caminhos locais em `/backoffice` para prevenir open redirect
 * e vazamento para rotas de jogador ou origens externas.
 */
export function resolveSafeAdminRedirect(nextPath: string | null | undefined): string {
  if (!nextPath) return "/backoffice";
  const trimmed = nextPath.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return "/backoffice";
  }
  if (trimmed === "/backoffice" || trimmed.startsWith("/backoffice/")) {
    return trimmed;
  }
  return "/backoffice";
}
