import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { seedDatabase } from "@/db/seed";
import * as avQueueRoute from "@/app/api/v1/admin/support/av-queue/route";
import * as pamAttachDownloadRoute from "@/app/api/v1/pam/support/tickets/[id]/attachments/[attachmentId]/route";
import * as pamAttachUploadRoute from "@/app/api/v1/pam/support/tickets/[id]/attachments/route";
import * as pamTicketsRoute from "@/app/api/v1/pam/support/tickets/route";
import { resolveAvMemoryProfile } from "@/lib/support/av-queue-worker";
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
const EICAR_PDF_B64 = Buffer.from(
  `%PDF-1.4\n1 0 obj << /Length ${EICAR_STR.length} >>\nstream\n${EICAR_STR}\nendstream\nendobj\n%%EOF`,
  "ascii",
).toString("base64");

function startMockClamd() {
  const server = net.createServer((sock) => {
    let buf = Buffer.alloc(0);
    let instream = false;
    const chunks: Buffer[] = [];
    sock.on("data", (c) => {
      buf = Buffer.concat([buf, c]);
      if (!instream && buf.subarray(0, 10).toString("ascii") === "zINSTREAM\0") {
        instream = true;
        buf = buf.subarray(10);
      }
      while (instream && buf.length >= 4) {
        const len = buf.readUInt32BE(0);
        if (len === 0) {
          const all = Buffer.concat(chunks).toString("ascii");
          sock.end(all.includes(EICAR_STR) ? "stream: Eicar-Signature FOUND\0" : "stream: OK\0");
          return;
        }
        if (buf.length < 4 + len) break;
        chunks.push(buf.subarray(4, 4 + len));
        buf = buf.subarray(4 + len);
      }
    });
  });
  return new Promise<{ port: number; close: () => Promise<void> }>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as net.AddressInfo;
      resolve({ port: addr.port, close: () => new Promise((r) => server.close(() => r())) });
    });
  });
}

describe("INFRA-PRIVATE-01 — Fila Assíncrona de Varredura AV em Quarentena", () => {
  const dbPath = path.join("/tmp", `cz-av-queue-${Date.now()}.db`);
  const storageDir = path.join("/tmp", `cz-av-storage-${Date.now()}`);
  const prevMode = process.env.IGC_AV_SCAN_MODE;
  const prevAddr = process.env.IGC_AV_SCANNER_ADDR;
  const prevMinMem = process.env.IGC_AV_MIN_FREE_MEM_MB;
  const prevStorage = process.env.IGC_STORAGE_DIR;

  beforeAll(() => {
    process.env.IGC_DB_PATH = dbPath;
    process.env.IGC_STORAGE_DIR = storageDir;
    process.env.IGC_AV_SCAN_MODE = "async_queue";
    process.env.IGC_AV_MIN_FREE_MEM_MB = "1";
    delete process.env.IGC_AV_SCANNER_ADDR;
    resetDbForTests();
    seedDatabase(getDb());
  });

  afterAll(() => {
    if (prevMode === undefined) delete process.env.IGC_AV_SCAN_MODE;
    else process.env.IGC_AV_SCAN_MODE = prevMode;
    if (prevAddr === undefined) delete process.env.IGC_AV_SCANNER_ADDR;
    else process.env.IGC_AV_SCANNER_ADDR = prevAddr;
    if (prevMinMem === undefined) delete process.env.IGC_AV_MIN_FREE_MEM_MB;
    else process.env.IGC_AV_MIN_FREE_MEM_MB = prevMinMem;
    if (prevStorage === undefined) delete process.env.IGC_STORAGE_DIR;
    else process.env.IGC_STORAGE_DIR = prevStorage;
    resetDbForTests();
    fs.rmSync(dbPath, { force: true });
    fs.rmSync(`${dbPath}-wal`, { force: true });
    fs.rmSync(`${dbPath}-shm`, { force: true });
    fs.rmSync(storageDir, { recursive: true, force: true });
  });

  it("mantém anexo em PENDING_SCAN (423), adia sob pressão de RAM e drena fila após recuperação do scanner", async () => {
    const alpha = await loginScoped("player.alpha@lab.igaming.test");
    const beta = await loginScoped("player.beta@lab.igaming.test");
    const finance = await loginScoped("finance@lab.igaming.test");
    const support = await loginScoped("support@lab.igaming.test");

    const tRes = await pamTicketsRoute.POST(
      makeScopedReq("/api/v1/pam/support/tickets", {
        method: "POST",
        jar: alpha,
        scope: "PLAYER",
        body: { category: "TECHNICAL_ERROR", subject: "Teste fila AV", message: "Upload assíncrono em quarentena." },
      }),
    );
    expect(tRes.status).toBe(201);
    const tid = (await tRes.json()).ticket.ticket.id as string;

    // 1. Sem scanner ativo, upload assíncrono fica PENDING_SCAN + QUARANTINED -> 423
    process.env.IGC_AV_SCANNER_ADDR = "127.0.0.1:19999";
    const upClean = await pamAttachUploadRoute.POST(
      makeScopedReq(`/api/v1/pam/support/tickets/${tid}/attachments`, {
        method: "POST",
        jar: alpha,
        scope: "PLAYER",
        body: { fileName: "clean.png", mimeType: "image/png", dataBase64: VALID_PNG_B64 },
      }),
      { params: Promise.resolve({ id: tid }) },
    );
    expect(upClean.status).toBe(201);
    const upCleanBody = await upClean.json();
    expect(upCleanBody.queued).toBe(true);
    expect(upCleanBody.attachment.scan_status).toBe("PENDING_SCAN");
    const cleanId = upCleanBody.attachment.id as string;

    const dlWhilePending = await pamAttachDownloadRoute.GET(
      makeScopedReq(`/api/v1/pam/support/tickets/${tid}/attachments/${cleanId}`, { jar: alpha, scope: "PLAYER" }),
      { params: Promise.resolve({ id: tid, attachmentId: cleanId }) },
    );
    expect(dlWhilePending.status).toBe(423);

    // 2. Finance sem permissão admin:support:read/reply recebe 403 na fila
    const finQueueGet = await avQueueRoute.GET(makeScopedReq("/api/v1/admin/support/av-queue", { jar: finance }));
    expect(finQueueGet.status).toBe(403);

    // 3. Scanner indisponível ao drenar -> SCAN_FAILED + permanece 423 fail-closed
    const drainFail = await avQueueRoute.POST(
      makeScopedReq("/api/v1/admin/support/av-queue", { method: "POST", jar: support, body: {} }),
    );
    expect(drainFail.status).toBe(200);
    const failBody = await drainFail.json();
    expect(failBody.failed).toBe(1);
    expect(failBody.clean).toBe(0);

    // 4. Guarda de memória proporcional adia execução quando MemAvailable < limite configurado e mantém anexo em 423
    expect(resolveAvMemoryProfile({} as NodeJS.ProcessEnv)).toEqual({
      scannerProfile: "clamscan_ondemand",
      estimatedPeakMb: 1050,
      osReserveMb: 400,
      minFreeMemMb: 1450,
    });
    expect(resolveAvMemoryProfile({ IGC_AV_PREFER_CLAMD: "true" } as NodeJS.ProcessEnv)).toEqual({
      scannerProfile: "clamd_resident",
      estimatedPeakMb: 0,
      osReserveMb: 400,
      minFreeMemMb: 400,
    });
    process.env.IGC_AV_MIN_FREE_MEM_MB = "999999";
    const deferred = await avQueueRoute.POST(
      makeScopedReq("/api/v1/admin/support/av-queue", { method: "POST", jar: support, body: {} }),
    );
    const deferredBody = await deferred.json();
    expect(deferredBody.deferredForMemory).toBe(true);
    expect(deferredBody.processed).toBe(0);
    expect(String(deferredBody.memoryUnavailableReason)).toContain("MemAvailable");
    const dlWhileDeferred = await pamAttachDownloadRoute.GET(
      makeScopedReq(`/api/v1/pam/support/tickets/${tid}/attachments/${cleanId}`, { jar: alpha, scope: "PLAYER" }),
      { params: Promise.resolve({ id: tid, attachmentId: cleanId }) },
    );
    expect(dlWhileDeferred.status).toBe(423);

    // 5. Reinicia scanner real mockado + adiciona PDF EICAR -> drena fila (CLEAN=1, INFECTED=1)
    process.env.IGC_AV_MIN_FREE_MEM_MB = "1";
    const upEicar = await pamAttachUploadRoute.POST(
      makeScopedReq(`/api/v1/pam/support/tickets/${tid}/attachments`, {
        method: "POST",
        jar: alpha,
        scope: "PLAYER",
        body: { fileName: "eicar.pdf", mimeType: "application/pdf", dataBase64: EICAR_PDF_B64 },
      }),
      { params: Promise.resolve({ id: tid }) },
    );
    const eicarBody = await upEicar.json();
    const eicarId = eicarBody.attachment.id as string;
    const eicarStorageKey = eicarBody.attachment.storage_key as string;

    const clamd = await startMockClamd();
    try {
      process.env.IGC_AV_SCANNER_ADDR = `127.0.0.1:${clamd.port}`;
      const drainOk = await avQueueRoute.POST(
        makeScopedReq("/api/v1/admin/support/av-queue", { method: "POST", jar: support, body: { limit: 10 } }),
      );
      const okJson = await drainOk.json();
      expect(okJson.clean).toBe(1);
      expect(okJson.infected).toBe(1);
      expect(fs.existsSync(path.join(storageDir, eicarStorageKey))).toBe(false);

      // Download autorizado para dono do PNG limpo (200), bloqueado cross-user (404) e EICAR permanece 423
      expect(
        (
          await pamAttachDownloadRoute.GET(
            makeScopedReq(`/api/v1/pam/support/tickets/${tid}/attachments/${cleanId}`, { jar: alpha, scope: "PLAYER" }),
            { params: Promise.resolve({ id: tid, attachmentId: cleanId }) },
          )
        ).status,
      ).toBe(200);
      expect(
        (
          await pamAttachDownloadRoute.GET(
            makeScopedReq(`/api/v1/pam/support/tickets/${tid}/attachments/${cleanId}`, { jar: beta, scope: "PLAYER" }),
            { params: Promise.resolve({ id: tid, attachmentId: cleanId }) },
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await pamAttachDownloadRoute.GET(
            makeScopedReq(`/api/v1/pam/support/tickets/${tid}/attachments/${eicarId}`, { jar: alpha, scope: "PLAYER" }),
            { params: Promise.resolve({ id: tid, attachmentId: eicarId }) },
          )
        ).status,
      ).toBe(423);
    } finally {
      await clamd.close();
    }
  });
});
