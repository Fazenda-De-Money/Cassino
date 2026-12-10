import fs from "node:fs";
import { getDb } from "./connection";
import { provisionFirstSuperAdmin } from "./provision-admin";

// Uso (operador autorizado, servidor parado):
//   IGC_DB_PATH=... IGC_PROVISION_ADMIN_EMAIL=... IGC_PROVISION_ADMIN_NAME=... IGC_PROVISION_ADMIN_PASSWORD=... \
//   IGC_PROVISION_TOTP_OUT=/caminho/novo-arquivo pnpm provision:admin
// A senha vem do ambiente (nunca argv). O URI TOTP é gravado só no arquivo indicado (0600) e nunca impresso.
const { IGC_PROVISION_ADMIN_EMAIL: email, IGC_PROVISION_ADMIN_NAME: name, IGC_PROVISION_ADMIN_PASSWORD: password, IGC_PROVISION_TOTP_OUT: out } =
  process.env;
if (!email || !name || !password || !out) {
  console.error("Defina IGC_PROVISION_ADMIN_EMAIL, IGC_PROVISION_ADMIN_NAME, IGC_PROVISION_ADMIN_PASSWORD e IGC_PROVISION_TOTP_OUT.");
  process.exit(2);
}
if (fs.existsSync(out)) {
  console.error("IGC_PROVISION_TOTP_OUT já existe; informe um caminho novo.");
  process.exit(2);
}
try {
  const { userId, otpauthUri } = provisionFirstSuperAdmin(getDb(), { email, displayName: name, password });
  fs.writeFileSync(out, `${otpauthUri}\n`, { mode: 0o600, flag: "wx" });
  console.log(`[provision] SUPER_ADMIN ${userId} criado com MFA obrigatório; URI TOTP gravado em ${out} (0600).`);
} catch (err) {
  const code = (err as { code?: string }).code ?? "PROVISION_FAILED";
  console.error(`[provision] ${code}: ${(err as Error).message}`);
  process.exit(1);
}
