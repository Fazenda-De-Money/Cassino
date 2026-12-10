import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { seedDatabase } from "@/db/seed";
import * as adminAttachDownloadRoute from "@/app/api/v1/admin/support/tickets/[id]/attachments/[attachmentId]/route";
import * as adminAttachScanRoute from "@/app/api/v1/admin/support/tickets/[id]/attachments/[attachmentId]/scan/route";
import * as pamAttachDownloadRoute from "@/app/api/v1/pam/support/tickets/[id]/attachments/[attachmentId]/route";
import * as pamAttachUploadRoute from "@/app/api/v1/pam/support/tickets/[id]/attachments/route";
import * as pamTicketsRoute from "@/app/api/v1/pam/support/tickets/route";
import { resolveAvScannerConfig } from "@/lib/support/av-scanner";
import { loginScoped, makeScopedReq } from "../helpers/session-06c";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

const VALID_PNG_B64 = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde,
]).toString("base64");

const EICAR_STR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
const EICAR_PDF_B64 = Buffer.from(`%PDF-1.4\n% ${EICAR_STR}\n1 0 obj << /Type /Catalog >> endobj\n%%EOF`, "ascii").toString("base64");

function startEphemeralClamd() {
  let delayMs = 0;
  const server = net.createServer((sock) => {
    let buf = Buffer.alloc(0);
    let instream = false;
    const chunks: Buffer[] = [];
    sock.on("data", async (c) => {
      buf = Buffer.concat([buf, c]);
      if (!instream && buf.subarray(0, 10).toString("ascii") === "zINSTREAM\0") {
        instream = true;
        buf = buf.subarray(10);
      }
      while (instream && buf.length >= 4) {
        const len = buf.readUInt32BE(0);
        if (len === 0) {
          if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
          const all = Buffer.concat(chunks).toString("ascii");
          sock.end(all.includes(EICAR_STR) ? "stream: Eicar-Test-Signature FOUND\0" : "stream: OK\0");
          return;
        }
        if (buf.length < 4 + len) break;
        chunks.push(buf.subarray(4, 4 + len));
        buf = buf.subarray(4 + len);
      }
    });
  });
  return new Promise<{ port: number; setDelay: (ms: number) => void; close: () => Promise<void> }>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as net.AddressInfo;
      resolve({
        port: addr.port,
        setDelay: (ms: number) => { delayMs = ms; },
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

describe("Support Attachments — Antivírus ClamAV INSTREAM & Quarentena Fail-Closed", () => {
  let dbFile = "";
  let storageDir = "";
  let clamd: Awaited<ReturnType<typeof startEphemeralClamd>>;

  beforeAll(async () => {
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    dbFile = path.join("/tmp", `igc-av-${tag}.db`);
    storageDir = path.join("/tmp", `igc-av-storage-${tag}`);
    process.env.IGC_ALLOW_SYNTHETIC_SEED = "true";
    process.env.IGC_STORAGE_DIR = storageDir;
    resetDbForTests(dbFile);
    seedDatabase(getDb());
    clamd = await startEphemeralClamd();
    process.env.IGC_AV_SCANNER_ADDR = `127.0.0.1:${clamd.port}`;
    process.env.IGC_AV_TIMEOUT_MS = "400";
  });

  afterAll(async () => {
    delete process.env.IGC_ALLOW_SYNTHETIC_SEED;
    delete process.env.IGC_AV_SCANNER_ADDR;
    delete process.env.IGC_AV_TIMEOUT_MS;
    delete process.env.IGC_STORAGE_DIR;
    await clamd.close();
    resetDbForTests();
    fs.rmSync(dbFile, { force: true });
    fs.rmSync(storageDir, { recursive: true, force: true });
  });

  it("rejeita scanner fora de loopback", () => {
    expect(() => resolveAvScannerConfig({ ...process.env, IGC_AV_SCANNER_ADDR: "av.externo.example:3310" })).toThrow(
      "AV_NON_LOOPBACK_FORBIDDEN",
    );
  });

  it("cobre CLEAN, EICAR INFECTED, incompatível, >5MB, timeout, scanner indisponível, cross-user e sem permissão", async () => {
    const alpha = await loginScoped("player.alpha@lab.igaming.test");
    const beta = await loginScoped("player.beta@lab.igaming.test");
    const admin = await loginScoped("admin.one@lab.igaming.test");
    const analyst = await loginScoped("finance@lab.igaming.test");

    const tRes = await pamTicketsRoute.POST(
      makeScopedReq("/api/v1/pam/support/tickets", {
        method: "POST",
        jar: alpha,
        body: { category: "TECHNICAL_ERROR", subject: "Teste AV anexos", message: "Anexando arquivos de teste." },
      }),
    );
    expect(tRes.status).toBe(201);
    const ticketId = (await tRes.json()).ticket.ticket.id as string;

    // 1) Arquivo válido -> CLEAN + RELEASED -> download 200
    const cleanUp = await pamAttachUploadRoute.POST(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}/attachments`, {
        method: "POST",
        jar: alpha,
        body: { fileName: "limpo.png", mimeType: "image/png", dataBase64: VALID_PNG_B64 },
      }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    expect(cleanUp.status).toBe(201);
    const cleanAtt = (await cleanUp.json()).attachment;
    expect(cleanAtt.scan_status).toBe("CLEAN");
    expect(cleanAtt.quarantine_status).toBe("RELEASED");

    const dlOk = await pamAttachDownloadRoute.GET(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}/attachments/${cleanAtt.id}`, { jar: alpha }),
      { params: Promise.resolve({ id: ticketId, attachmentId: cleanAtt.id }) },
    );
    expect(dlOk.status).toBe(200);

    // 2) Cross-user (beta) -> 404; Admin sem permissão -> 403
    const dlBeta = await pamAttachDownloadRoute.GET(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}/attachments/${cleanAtt.id}`, { jar: beta }),
      { params: Promise.resolve({ id: ticketId, attachmentId: cleanAtt.id }) },
    );
    expect(dlBeta.status).toBe(404);
    const dlNoPerm = await adminAttachDownloadRoute.GET(
      makeScopedReq(`/api/v1/admin/support/tickets/${ticketId}/attachments/${cleanAtt.id}`, { jar: analyst }),
      { params: Promise.resolve({ id: ticketId, attachmentId: cleanAtt.id }) },
    );
    expect(dlNoPerm.status).toBe(403);

    // 3) Arquivo incompatível (SVG/exe) -> 400; > 5MB -> 413
    const badMime = await pamAttachUploadRoute.POST(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}/attachments`, {
        method: "POST",
        jar: alpha,
        body: { fileName: "x.svg", mimeType: "image/svg+xml", dataBase64: Buffer.from("<svg/>").toString("base64") },
      }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    expect(badMime.status).toBe(400);

    const tooBig = await pamAttachUploadRoute.POST(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}/attachments`, {
        method: "POST",
        jar: alpha,
        body: { fileName: "grande.png", mimeType: "image/png", dataBase64: Buffer.alloc(5 * 1024 * 1024 + 64, 0).toString("base64") },
      }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    expect(tooBig.status).toBe(413);

    // 4) EICAR embutido em PDF válido -> INFECTED + QUARANTINED -> 423 + payload apagado do disco + re-scan recusado (409)
    const eicarUp = await pamAttachUploadRoute.POST(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}/attachments`, {
        method: "POST",
        jar: alpha,
        body: { fileName: "eicar.pdf", mimeType: "application/pdf", dataBase64: EICAR_PDF_B64 },
      }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    expect(eicarUp.status).toBe(201);
    const eicarAtt = (await eicarUp.json()).attachment;
    expect(eicarAtt.scan_status).toBe("INFECTED");
    expect(eicarAtt.quarantine_status).toBe("QUARANTINED");
    expect(fs.existsSync(path.join(storageDir, eicarAtt.storage_key))).toBe(false);

    const dlEicar = await pamAttachDownloadRoute.GET(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}/attachments/${eicarAtt.id}`, { jar: alpha }),
      { params: Promise.resolve({ id: ticketId, attachmentId: eicarAtt.id }) },
    );
    expect(dlEicar.status).toBe(423);

    const rescanBlocked = await adminAttachScanRoute.POST(
      makeScopedReq(`/api/v1/admin/support/tickets/${ticketId}/attachments/${eicarAtt.id}/scan`, { method: "POST", jar: admin }),
      { params: Promise.resolve({ id: ticketId, attachmentId: eicarAtt.id }) },
    );
    expect(rescanBlocked.status).toBe(409);

    // 5) Timeout do scanner -> SCAN_FAILED + QUARANTINED -> 423
    clamd.setDelay(700);
    const toUp = await pamAttachUploadRoute.POST(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}/attachments`, {
        method: "POST",
        jar: alpha,
        body: { fileName: "timeout.png", mimeType: "image/png", dataBase64: VALID_PNG_B64 },
      }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    clamd.setDelay(0);
    const toAtt = (await toUp.json()).attachment;
    expect(toAtt.scan_status).toBe("SCAN_FAILED");
    expect(toAtt.quarantine_status).toBe("QUARANTINED");
    expect(
      (
        await pamAttachDownloadRoute.GET(
          makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}/attachments/${toAtt.id}`, { jar: alpha }),
          { params: Promise.resolve({ id: ticketId, attachmentId: toAtt.id }) },
        )
      ).status,
    ).toBe(423);

    // 6) Reprocessamento admin após recuperação -> CLEAN + RELEASED -> 200
    const rescanOk = await adminAttachScanRoute.POST(
      makeScopedReq(`/api/v1/admin/support/tickets/${ticketId}/attachments/${toAtt.id}/scan`, { method: "POST", jar: admin }),
      { params: Promise.resolve({ id: ticketId, attachmentId: toAtt.id }) },
    );
    expect(rescanOk.status).toBe(200);
    expect((await rescanOk.json()).attachment.scan_status).toBe("CLEAN");

    // 7) Scanner indisponível -> SCAN_FAILED + QUARANTINED -> 423 fail-closed
    process.env.IGC_AV_SCANNER_ADDR = "127.0.0.1:1";
    const downUp = await pamAttachUploadRoute.POST(
      makeScopedReq(`/api/v1/pam/support/tickets/${ticketId}/attachments`, {
        method: "POST",
        jar: alpha,
        body: { fileName: "down.png", mimeType: "image/png", dataBase64: VALID_PNG_B64 },
      }),
      { params: Promise.resolve({ id: ticketId }) },
    );
    const downAtt = (await downUp.json()).attachment;
    expect(downAtt.scan_status).toBe("SCAN_FAILED");
    expect(downAtt.quarantine_status).toBe("QUARANTINED");
    expect(
      (
        await adminAttachDownloadRoute.GET(
          makeScopedReq(`/api/v1/admin/support/tickets/${ticketId}/attachments/${downAtt.id}`, { jar: admin }),
          { params: Promise.resolve({ id: ticketId, attachmentId: downAtt.id }) },
        )
      ).status,
    ).toBe(423);
  });
});
