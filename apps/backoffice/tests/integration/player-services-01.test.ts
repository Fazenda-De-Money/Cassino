import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import * as adminMsgRoute from "@/app/api/v1/admin/support/tickets/[id]/messages/route";
import * as adminTicketRoute from "@/app/api/v1/admin/support/tickets/[id]/route";
import * as adminQueueRoute from "@/app/api/v1/admin/support/tickets/route";
import * as pamAvatarRoute from "@/app/api/v1/pam/avatar/route";
import * as pamNotifIdRoute from "@/app/api/v1/pam/notifications/[id]/route";
import * as pamNotifReadAllRoute from "@/app/api/v1/pam/notifications/read-all/route";
import * as pamNotifRoute from "@/app/api/v1/pam/notifications/route";
import * as pamPrefsRoute from "@/app/api/v1/pam/preferences/route";
import * as pamAttachDownloadRoute from "@/app/api/v1/pam/support/tickets/[id]/attachments/[attachmentId]/route";
import * as pamAttachUploadRoute from "@/app/api/v1/pam/support/tickets/[id]/attachments/route";
import * as pamMsgRoute from "@/app/api/v1/pam/support/tickets/[id]/messages/route";
import * as pamTicketIdRoute from "@/app/api/v1/pam/support/tickets/[id]/route";
import * as pamTicketsRoute from "@/app/api/v1/pam/support/tickets/route";
import { loginScoped, makeScopedReq } from "../helpers/session-06c";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

const VALID_PNG_B64 = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde,
]).toString("base64");

const CLEAN_PDF_B64 = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF").toString("base64");

describe("PLAYER-SERVICES-01 — Suporte, Anexos, Preferências, Avatar e Notificações", () => {
  let dbFile = "";
  let storageDir = "";
  const savedSeed = process.env.IGC_ALLOW_SYNTHETIC_SEED;
  const savedStorage = process.env.IGC_STORAGE_DIR;

  beforeEach(() => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    dbFile = path.join("/tmp", `ps01-${suffix}.db`);
    storageDir = path.join("/tmp", `ps01-storage-${suffix}`);
    process.env.IGC_ALLOW_SYNTHETIC_SEED = "true";
    process.env.IGC_STORAGE_DIR = storageDir;
    resetDbForTests(dbFile);
    getDb();
  });

  afterEach(() => {
    process.env.IGC_ALLOW_SYNTHETIC_SEED = savedSeed;
    if (savedStorage === undefined) delete process.env.IGC_STORAGE_DIR;
    else process.env.IGC_STORAGE_DIR = savedStorage;
    resetDbForTests();
    for (const s of ["", "-wal", "-shm"]) fs.rmSync(dbFile + s, { force: true });
    fs.rmSync(storageDir, { recursive: true, force: true });
  });

  it("fluxo completo de chamado: idempotência, isolamento BOLA, nota interna restrita, notificação e máquina de estados", async () => {
    const alpha = await loginScoped("player.alpha@lab.igaming.test", { scope: "PLAYER" });
    const beta = await loginScoped("player.beta@lab.igaming.test", { scope: "PLAYER" });
    const supportOp = await loginScoped("support@lab.igaming.test", { scope: "ADMIN" });
    const financeOp = await loginScoped("finance@lab.igaming.test", { scope: "ADMIN" });

    // 1. Criação com idempotencyKey
    const reqCreate = makeScopedReq("/api/v1/pam/support/tickets", {
      method: "POST",
      jar: alpha,
      body: {
        category: "TECHNICAL_ERROR",
        priority: "HIGH",
        subject: "Erro ao abrir perfil no Chrome",
        message: "Mensagem detalhada do problema encontrado no navegador.",
        idempotencyKey: "idemp-ps01-1",
      },
    });
    const res1 = await pamTicketsRoute.POST(reqCreate);
    expect(res1.status).toBe(201);
    const created = (await res1.json()) as { deduplicated: boolean; ticket: { ticket: { id: string } } };
    const ticketId = created.ticket.ticket.id;

    const resDup = await pamTicketsRoute.POST(
      makeScopedReq("/api/v1/pam/support/tickets", {
        method: "POST",
        jar: alpha,
        body: {
          category: "TECHNICAL_ERROR",
          priority: "HIGH",
          subject: "Erro ao abrir perfil no Chrome",
          message: "Mensagem detalhada do problema encontrado no navegador.",
          idempotencyKey: "idemp-ps01-1",
        },
      }),
    );
    expect(resDup.status).toBe(200);
    expect(((await resDup.json()) as { deduplicated: boolean }).deduplicated).toBe(true);

    // 2. Isolamento BOLA: Player Beta não acessa nem responde chamado de Alpha
    const betaRead = await pamTicketIdRoute.GET(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}`, { jar: beta }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    expect(betaRead.status).toBe(404);

    const betaReply = await pamMsgRoute.POST(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}/messages`, {
        method: "POST",
        jar: beta,
        body: { body: "Tentativa indevida" },
      }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    expect(betaReply.status).toBe(404);

    // 3. RBAC admin: Analista financeiro negado (403); Operador Support autorizado (200)
    const finRes = await adminQueueRoute.GET(makeScopedReq("/api/v1/admin/support/tickets", { jar: financeOp }));
    expect(finRes.status).toBe(403);

    const supQueueRes = await adminQueueRoute.GET(makeScopedReq("/api/v1/admin/support/tickets", { jar: supportOp }));
    expect(supQueueRes.status).toBe(200);
    const queueData = (await supQueueRes.json()) as { counters: { OPEN: number; total: number } };
    expect(queueData.counters.OPEN).toBe(1);
    expect(queueData.counters.total).toBe(1);

    // 4. Operador registra nota interna e depois resposta pública
    const internalRes = await adminMsgRoute.POST(
      makeScopedReq(`/api/v1/admin/support/tickets/${ticketId}/messages`, {
        method: "POST",
        jar: supportOp,
        body: { body: "SEGREDO_INTERNO_TRIAGEM_N2", isInternal: true },
      }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    expect(internalRes.status).toBe(201);

    const publicRes = await adminMsgRoute.POST(
      makeScopedReq(`/api/v1/admin/support/tickets/${ticketId}/messages`, {
        method: "POST",
        jar: supportOp,
        body: { body: "Equipe analisou seu relato e aplicou a correção.", isInternal: false },
      }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    expect(publicRes.status).toBe(201);

    // 5. Player NÃO recebe nota interna, MAS vê resposta pública e notificação gerada
    const alphaDetailRes = await pamTicketIdRoute.GET(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}`, { jar: alpha }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    const alphaDetailText = await alphaDetailRes.text();
    expect(alphaDetailText).not.toContain("SEGREDO_INTERNO_TRIAGEM_N2");
    expect(alphaDetailText).toContain("Equipe analisou seu relato");

    const notifRes = await pamNotifRoute.GET(makeScopedReq("/api/v1/pam/notifications", { jar: alpha }));
    const notifBody = (await notifRes.json()) as { items: Array<{ id: string; type: string }>; unreadCount: number };
    expect(notifBody.unreadCount).toBe(1);
    expect(notifBody.items[0]?.type).toBe("SUPPORT_REPLY");

    // 6. Segurança granular pelo contrato V2 (sem fallback): grant revogado → 403; leitura sem reply → sem notas internas
    getDb().prepare("DELETE FROM role_permissions WHERE role = 'SUPPORT' AND permission = 'admin:support:read'").run();
    const supportForbidden = await adminTicketRoute.GET(
      makeScopedReq(`/api/v1/admin/support/tickets/${ticketId}`, { jar: supportOp }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    expect(supportForbidden.status).toBe(403);
    getDb()
      .prepare("INSERT INTO role_permissions (role, permission, updated_at) VALUES ('SUPPORT', 'admin:support:read', ?)")
      .run(new Date().toISOString());

    const readOnlyOp = await loginScoped("security@lab.igaming.test", { scope: "ADMIN" });
    const detailNoNotes = await adminTicketRoute.GET(
      makeScopedReq(`/api/v1/admin/support/tickets/${ticketId}`, { jar: readOnlyOp }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    expect(detailNoNotes.status).toBe(200);
    expect(await detailNoNotes.text()).not.toContain("SEGREDO_INTERNO_TRIAGEM_N2");

    const detailWithNotes = await adminTicketRoute.GET(
      makeScopedReq(`/api/v1/admin/support/tickets/${ticketId}`, { jar: supportOp }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    expect(await detailWithNotes.text()).toContain("SEGREDO_INTERNO_TRIAGEM_N2");

    // 6b. Matriz V2 por ação: SUPPORT não atribui nem encerra; COMPLIANCE encerra mas não atribui; ADMIN atribui.
    const compliance = await loginScoped("compliance@lab.igaming.test", { scope: "ADMIN" });
    const adminOp = await loginScoped("admin.one@lab.igaming.test", { scope: "ADMIN" });
    const patch = (jar: typeof alpha, body: Record<string, unknown>) =>
      adminTicketRoute.PATCH(makeScopedReq(`/api/v1/admin/support/tickets/${ticketId}`, { method: "PATCH", jar, body }), { params: Promise.resolve({ id: ticketId }) });
    expect((await patch(supportOp, { assignedTo: supportOp.userId })).status).toBe(403);
    expect((await patch(supportOp, { status: "RESOLVED" })).status).toBe(403);
    expect((await patch(compliance, { assignedTo: supportOp.userId })).status).toBe(403);
    expect((await patch(compliance, { status: "RESOLVED", assignedTo: supportOp.userId })).status).toBe(403); // misto exige as duas
    expect((await patch(adminOp, { assignedTo: supportOp.userId, status: "IN_PROGRESS", note: "Atribuição ao plantão" })).status).toBe(200);
    expect((await patch(compliance, { status: "RESOLVED", note: "Resolvido pela conformidade" })).status).toBe(200);
    expect((await patch(adminOp, { status: "IN_PROGRESS", note: "Reaberto para o ciclo do titular" })).status).toBe(200);

    // 7. Ciclo Encerrar + Reabrir (limite 3)
    for (let i = 0; i < 3; i += 1) {
      const closeRes = await pamTicketIdRoute.PATCH(
        makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}`, {
          method: "PATCH",
          jar: alpha,
          body: { action: "CLOSE" },
        }),
        { params: Promise.resolve({ id: ticketId }) },
      );
      expect(closeRes.status).toBe(200);
      const reopenRes = await pamTicketIdRoute.PATCH(
        makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}`, {
          method: "PATCH",
          jar: alpha,
          body: { action: "REOPEN" },
        }),
        { params: Promise.resolve({ id: ticketId }) },
      );
      expect(reopenRes.status).toBe(200);
    }
    await pamTicketIdRoute.PATCH(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}`, { method: "PATCH", jar: alpha, body: { action: "CLOSE" } }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    const fourthReopen = await pamTicketIdRoute.PATCH(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}`, { method: "PATCH", jar: alpha, body: { action: "REOPEN" } }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    expect(fourthReopen.status).toBe(409);
  });

  it("anexos seguros, bloqueio de payload perigoso, preferências, avatar persistente e notificações isoladas", async () => {
    const alpha = await loginScoped("player.alpha@lab.igaming.test", { scope: "PLAYER" });
    const beta = await loginScoped("player.beta@lab.igaming.test", { scope: "PLAYER" });

    const ticketRes = await pamTicketsRoute.POST(
      makeScopedReq("/api/v1/pam/support/tickets", {
        method: "POST",
        jar: alpha,
        body: { category: "MY_ACCOUNT", subject: "Teste de anexo e avatar", message: "Validando formatos aceitos e bloqueados." },
      }),
    );
    const ticketId = ((await ticketRes.json()) as { ticket: { ticket: { id: string } } }).ticket.ticket.id;

    // SVG / ELF / PDF ativo bloqueados; PNG e PDF limpo aceitos
    for (const bad of [
      { fileName: "evil.svg", mimeType: "image/svg+xml", dataBase64: Buffer.from("<svg onload=alert(1)/>").toString("base64") },
      { fileName: "bin.png", mimeType: "image/png", dataBase64: Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0, 0, 0, 0, 0, 0, 0, 0]).toString("base64") },
      { fileName: "script.pdf", mimeType: "application/pdf", dataBase64: Buffer.from("%PDF-1.4\n/OpenAction /JavaScript").toString("base64") },
    ]) {
      const rejected = await pamAttachUploadRoute.POST(
        makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}/attachments`, { method: "POST", jar: alpha, body: bad }),
        { params: Promise.resolve({ id: ticketId }) },
      );
      expect(rejected.status).toBe(400);
    }

    const okPng = await pamAttachUploadRoute.POST(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}/attachments`, {
        method: "POST",
        jar: alpha,
        body: { fileName: "../../evil/prova.png", mimeType: "image/png", dataBase64: VALID_PNG_B64 },
      }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    expect(okPng.status).toBe(201);
    const att = ((await okPng.json()) as { attachment: { id: string; original_name: string; scan_status: string } }).attachment;
    expect(att.original_name).toBe("prova.png");
    expect(att.scan_status).toBe("UNSCANNED_NO_LOCAL_AV");

    const okPdf = await pamAttachUploadRoute.POST(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}/attachments`, {
        method: "POST",
        jar: alpha,
        body: { fileName: "comprovante.pdf", mimeType: "application/pdf", dataBase64: CLEAN_PDF_B64 },
      }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    expect(okPdf.status).toBe(201);

    // INTEGRATION-03: sem antivírus local, anexo em quarentena não é entregue nem ao dono (423); Beta segue sem enxergá-lo (404)
    const alphaDl = await pamAttachDownloadRoute.GET(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}/attachments/${att.id}`, { jar: alpha }),
      { params: Promise.resolve({ id: ticketId, attachmentId: att.id }) },
    );
    expect(alphaDl.status).toBe(423);
    expect(((await alphaDl.json()) as { error: { code: string } }).error.code).toBe("ATTACHMENT_QUARANTINED");

    const betaDl = await pamAttachDownloadRoute.GET(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}/attachments/${att.id}`, { jar: beta }),
      { params: Promise.resolve({ id: ticketId, attachmentId: att.id }) },
    );
    expect(betaDl.status).toBe(404);

    // Preferências persistentes e isoladas
    // V2: preferências exigem pam:preferences:write (revogação nega, mesmo com pam:self:write).
    getDb().prepare("DELETE FROM role_permissions WHERE role = 'PLAYER' AND permission = 'pam:preferences:write'").run();
    expect((await pamPrefsRoute.PATCH(makeScopedReq("/api/v1/pam/preferences", { method: "PATCH", jar: alpha, body: { theme: "light" } }))).status).toBe(403);
    getDb().prepare("INSERT INTO role_permissions (role, permission, granted_by, updated_at) VALUES ('PLAYER', 'pam:preferences:write', 'test', 'now')").run();
    const prefSave = await pamPrefsRoute.PATCH(
      makeScopedReq("/api/v1/pam/preferences", {
        method: "PATCH",
        jar: alpha,
        body: { theme: "light", locale: "en-US", favoriteIds: ["obsidian-bull"] },
      }),
    );
    expect(prefSave.status).toBe(200);
    const betaPrefs = (await (await pamPrefsRoute.GET(makeScopedReq("/api/v1/pam/preferences", { jar: beta }))).json()) as {
      preferences: { theme: string; favoriteIds: string[] };
    };
    expect(betaPrefs.preferences.theme).toBe("dark");
    expect(betaPrefs.preferences.favoriteIds).toEqual([]);

    // Avatar persistente: salva v1 -> substitui v2 (remove arquivo antigo) -> remove
    const av1 = await pamAvatarRoute.PUT(
      makeScopedReq("/api/v1/pam/avatar", {
        method: "PUT",
        jar: alpha,
        body: { fileName: "avatar1.png", mimeType: "image/png", dataBase64: VALID_PNG_B64 },
      }),
    );
    expect(av1.status).toBe(200);
    expect(((await av1.json()) as { avatar: { version: number } }).avatar.version).toBe(1);

    const av2 = await pamAvatarRoute.PUT(
      makeScopedReq("/api/v1/pam/avatar", {
        method: "PUT",
        jar: alpha,
        body: { fileName: "avatar2.png", mimeType: "image/png", dataBase64: VALID_PNG_B64 },
      }),
    );
    expect(((await av2.json()) as { avatar: { version: number } }).avatar.version).toBe(2);

    const avDel = await pamAvatarRoute.DELETE(makeScopedReq("/api/v1/pam/avatar", { method: "DELETE", jar: alpha }));
    expect(((await avDel.json()) as { avatar: { hasAvatar: boolean } }).avatar.hasAvatar).toBe(false);

    // Mark notification read / read-all
    const nReadAll = await pamNotifReadAllRoute.POST(
      makeScopedReq("/api/v1/pam/notifications/read-all", { method: "POST", jar: alpha }),
    );
    expect(nReadAll.status).toBe(200);
    const nPatchMissing = await pamNotifIdRoute.PATCH(
      makeScopedReq("/api/v1/pam/notifications/missing-id", { method: "PATCH", jar: alpha, body: { status: "READ" } }),
      { params: Promise.resolve({ id: "missing-id" }) },
    );
    expect(nPatchMissing.status).toBe(404);
  });
});
