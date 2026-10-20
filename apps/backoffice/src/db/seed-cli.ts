import { getDb, resolveDbPath } from "@/db";

const db = getDb();
const count = db.prepare("SELECT COUNT(*) as total FROM users").get() as { total: number };
console.log(`[seed] Banco pronto em ${resolveDbPath()} (${count.total} usuários sintéticos).`);
