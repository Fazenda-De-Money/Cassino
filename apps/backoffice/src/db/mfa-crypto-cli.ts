import { getDb } from "./connection";
import { migratePlaintextMfaSecrets, rotateEncryptedMfaSecrets } from "../lib/security/mfa-crypto";

const mode = process.argv[2];
if (mode !== "migrate" && mode !== "rotate") {
  console.error("Uso: pnpm mfa:migrate | pnpm mfa:rotate [targetKeyId]");
  process.exit(2);
}

const db = getDb();
if (mode === "migrate") {
  const res = migratePlaintextMfaSecrets(db, null);
  console.log(`[mfa-crypto] migrate concluído: migrated=${res.migratedCount} alreadyEncrypted=${res.alreadyEncryptedCount}`);
  if (!res.residuePurged) console.warn("[mfa-crypto] AVISO: VACUUM não concluído; pare o serviço e rode novamente para remover resíduos.");
} else {
  const targetKeyId = process.argv[3];
  const res = rotateEncryptedMfaSecrets(db, targetKeyId, null);
  console.log(`[mfa-crypto] rotate concluído: rotated=${res.rotatedCount} activeKeyId=${res.activeKeyId}`);
  if (!res.residuePurged) console.warn("[mfa-crypto] AVISO: VACUUM não concluído; pare o serviço e rode novamente para remover resíduos.");
}
