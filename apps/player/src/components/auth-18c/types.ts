export type AuthProposalId = "emerald-entrance" | "guardians" | "emerald-motion";

export type AuthPanelTab = "login" | "register" | "recover";

export type SceneSignal =
  | "idle"
  | "focus-identity"
  | "focus-password"
  | "password-visible"
  | "loading"
  | "error"
  | "mfa"
  | "recover"
  | "session-expired"
  | "confirmed";

export interface ProposalShellProps {
  initialReason?: string | null;
  initialMode?: AuthPanelTab;
}
