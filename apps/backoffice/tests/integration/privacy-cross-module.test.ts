import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import * as anonymizeRoute from "@/app/api/v1/admin/privacy/anonymize/route";
import * as adminMsgRoute from "@/app/api/v1/admin/support/tickets/[id]/messages/route";
import * as closeRoute from "@/app/api/v1/pam/close-account/route";
import * as pamAvatarRoute from "@/app/api/v1/pam/avatar/route";
import * as pamPrefsRoute from "@/app/api/v1/pam/preferences/route";
import * as exportRoute from "@/app/api/v1/pam/privacy/export/route";
import * as pamAttachUploadRoute from "@/app/api/v1/pam/support/tickets/[id]/attachments/route";
import * as pamTicketsRoute from "@/app/api/v1/pam/support/tickets/route";
import { LAB_DEFAULT_PASSWORD } from "@/db/seed";
import { loginScoped, makeScopedReq } from "../helpers/session-06c";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0, 0x90, 0x77, 0x53, 0xde]).toString("base64");

/** INTEGRATION-03 P0-7: inventário do titular entre módulos e exclusões obrigatórias na exportação/anonimização. */
describe("privacidade entre módulos (PAM + suporte + preferências + avatar + notificações)", () => {
  let dbFile = "";
  let storageDir = "";
  beforeEach(() => {
    const sfx = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    dbFile = path.join("/tmp", `priv-x-${sfx}.db`);
    storageDir = path.join("/tmp", `priv-x-storage-${sfx}`);
    process.env.IGC_ALLOW_SYNTHETIC_SEED = "true";
    process.env.IGC_STORAGE_DIR = storageDir;
    resetDbForTests(dbFile);
    getDb();
  });
  afterEach(() => {
    resetDbForTests();
    for (const s of ["", "-wal", "-shm"]) fs.rmSync(dbFile + s, { force: true });
    fs.rmSync(storageDir, { recursive: true, force: true });
  });

  it("exporta só o que é do titular, sem nota interna, chaves de armazenamento ou dados de terceiros; anonimização remove avatar", async () => {
    const alpha = await loginScoped("player.alpha@lab.igaming.test", { scope: "PLAYER" });
    const beta = await loginScoped("player.beta@lab.igaming.test", { scope: "PLAYER" });
    const support = await loginScoped("support@lab.igaming.test", { scope: "ADMIN" });
    const compliance = await loginScoped("compliance@lab.igaming.test", { scope: "ADMIN" });
    const open = async (jar: typeof alpha, subject: string) =>
      ((await (await pamTicketsRoute.POST(makeScopedReq("/api/v1/pam/support/tickets", { method: "POST", jar, body: { category: "MY_ACCOUNT", priority: "LOW", subject, message: `Mensagem do titular ${subject}` } }))).json()) as { ticket: { ticket: { id: string } } }).ticket.ticket.id;
    const ticket = await open(alpha, "Chamado ALFA_PROPRIO");
    await open(beta, "Chamado BETA_TERCEIRO");
    const params = { params: Promise.resolve({ id: ticket }) };
    expect((await adminMsgRoute.POST(makeScopedReq(`/x/${ticket}/messages`, { method: "POST", jar: support, body: { body: "NOTA_INTERNA_SIGILOSA", isInternal: true } }), params)).status).toBe(201);
    expect((await adminMsgRoute.POST(makeScopedReq(`/x/${ticket}/messages`, { method: "POST", jar: support, body: { body: "RESPOSTA_PUBLICA_EQUIPE" } }), params)).status).toBe(201);
    expect((await pamAttachUploadRoute.POST(makeScopedReq(`/x/${ticket}/attachments`, { method: "POST", jar: alpha, body: { fileName: "prova.png", mimeType: "image/png", dataBase64: PNG } }), params)).status).toBe(201);
    expect((await pamPrefsRoute.PATCH(makeScopedReq("/api/v1/pam/preferences", { method: "PATCH", jar: alpha, body: { theme: "light" } }))).status).toBe(200);
    expect((await pamAvatarRoute.PUT(makeScopedReq("/api/v1/pam/avatar", { method: "PUT", jar: alpha, body: { fileName: "a.png", mimeType: "image/png", dataBase64: PNG } }))).status).toBe(200);

    const res = await exportRoute.GET(makeScopedReq("/api/v1/pam/privacy/export", { jar: alpha }));
    expect(res.status).toBe(200);
    const text = await res.text();
    const bundle = (JSON.parse(text) as { export: unknown }).export as { supportTickets: Array<{ messages: Array<{ author: string; body: string }>; attachments: unknown[] }>; preferences: { theme: string }; avatar: { sha256: string } | null; notifications: unknown[] };
    expect(bundle.supportTickets).toHaveLength(1);
    expect(text).toContain("ALFA_PROPRIO");
    expect(text).toContain("RESPOSTA_PUBLICA_EQUIPE");
    expect(bundle.supportTickets[0].attachments).toHaveLength(1);
    expect(bundle.preferences.theme).toBe("light");
    expect(bundle.avatar?.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(bundle.notifications.length).toBeGreaterThan(0); // resposta pública gerou notificação
    for (const forbidden of ["NOTA_INTERNA_SIGILOSA", "BETA_TERCEIRO", "storage_key", "mfa_secret", "password_hash", "token_hash", support.userId, "support@lab.igaming.test"]) {
      expect(text).not.toContain(forbidden);
    }

    expect((await closeRoute.POST(makeScopedReq("/api/v1/pam/close-account", { method: "POST", jar: alpha, body: { currentPassword: LAB_DEFAULT_PASSWORD, reason: "Encerramento sintético para teste LGPD" } }))).status).toBe(200);
    const db = getDb();
    const avatarKey = (db.prepare("SELECT storage_key FROM player_avatars WHERE user_id = ?").get(alpha.userId) as { storage_key: string }).storage_key;
    const files = () => fs.readdirSync(storageDir, { recursive: true }).map(String);
    expect(files().some((f) => f.includes(path.basename(avatarKey)))).toBe(true);
    const anon = await anonymizeRoute.POST(makeScopedReq("/api/v1/admin/privacy/anonymize", { method: "POST", jar: compliance, body: { targetUserId: alpha.userId, justification: "Solicitação LGPD sintética pós-encerramento" } }));
    expect(anon.status).toBe(200);
    const count = (sql: string) => (db.prepare(sql).get(alpha.userId) as { n: number }).n;
    expect(count("SELECT COUNT(*) n FROM player_avatars WHERE user_id = ?")).toBe(0);
    expect(count("SELECT COUNT(*) n FROM player_account_preferences WHERE user_id = ?")).toBe(0);
    expect(count("SELECT COUNT(*) n FROM player_notifications WHERE user_id = ?")).toBe(0);
    expect(count("SELECT COUNT(*) n FROM support_tickets WHERE user_id = ?")).toBe(1); // sem expurgo automático
    expect(files().some((f) => f.includes(path.basename(avatarKey)))).toBe(false);
    expect(count("SELECT COUNT(*) n FROM support_tickets t JOIN users u ON u.id = t.user_id WHERE u.id <> ?")).toBe(1); // terceiro intacto
  });
});
