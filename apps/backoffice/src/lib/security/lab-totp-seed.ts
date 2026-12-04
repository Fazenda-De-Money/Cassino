import crypto from "node:crypto";
import { base32Encode } from "@/lib/security/totp";

/**
 * Deriva segredo TOTP sintético determinístico para operadores semeados no laboratório local.
 * Permite login administrativo com MFA real obrigatória sem credenciais estáticas em código-fonte.
 */
export function deriveLabAdminTotpSecret(userId: string): string {
  const seed = process.env.IGC_LAB_TOTP_SEED || "CORE_ZERO_LAB_TOTP_V1";
  const digest = crypto.createHmac("sha256", seed).update(userId).digest();
  return base32Encode(digest.subarray(0, 20));
}
