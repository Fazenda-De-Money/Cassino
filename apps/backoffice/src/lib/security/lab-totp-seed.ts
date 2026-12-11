import crypto from "node:crypto";
import { base32Encode } from "@/lib/security/totp";

/**
 * Deriva segredo TOTP sintético exclusivamente em ambiente de teste/laboratório autorizado.
 * Falha fechado em produção ou quando `IGC_LAB_TOTP_SEED` está ausente fora de `NODE_ENV=test`.
 */
export function deriveLabAdminTotpSecret(userId: string): string {
  if (process.env.NODE_ENV === "production" && process.env.IGC_ALLOW_SYNTHETIC_SEED !== "true") {
    throw new Error("LAB_TOTP_SEED_FORBIDDEN_IN_PRODUCTION");
  }
  const configuredSeed = (process.env.IGC_LAB_TOTP_SEED || "").trim();
  if (configuredSeed.length === 0 && process.env.NODE_ENV !== "test" && process.env.IGC_ALLOW_SYNTHETIC_SEED !== "true") {
    throw new Error("IGC_LAB_TOTP_SEED_REQUIRED");
  }
  const seed = configuredSeed || "CORE_ZERO_TEST_ONLY_TOTP_SEED";
  const digest = crypto.createHmac("sha256", seed).update(userId).digest();
  return base32Encode(digest.subarray(0, 20));
}
