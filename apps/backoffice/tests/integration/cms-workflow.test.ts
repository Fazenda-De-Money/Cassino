import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { AUTHORIZED_DEMO_ROUTES, isAllowedInternalHref } from "@/lib/cms/model";
import { listOrphanAssets, purgeOrphanAssets } from "@/lib/cms/assets";
import { publishedSnapshot } from "@/lib/cms/service";
import { verifyAuditChain } from "@/lib/security/audit";
import * as assetsRoute from "@/app/api/v1/admin/content/assets/route";
import * as assetIdRoute from "@/app/api/v1/admin/content/assets/[id]/route";
import * as itemRoute from "@/app/api/v1/admin/content/items/[id]/route";
import * as diffRoute from "@/app/api/v1/admin/content/items/[id]/diff/route";
import * as rollbackRoute from "@/app/api/v1/admin/content/items/[id]/rollback/route";
import * as transitionRoute from "@/app/api/v1/admin/content/items/[id]/transition/route";
import * as itemsRoute from "@/app/api/v1/admin/content/items/route";
import * as publishedRoute from "@/app/api/v1/internal/content/published/route";
import * as publicAssetRoute from "@/app/api/v1/internal/content/assets/[id]/route";
import { type ScopedSessionJar, loginScoped, makeScopedReq } from "../helpers/session-06c";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const p = (id: string) => ({ params: Promise.resolve({ id }) });

async function image(w: number, h: number, format: "png" | "jpeg" | "webp" = "png") {
  return sharp({ create: { width: w, height: h, channels: 3, background: { r: 12, g: 90, b: 60 } } })
    .withMetadata({ exif: { IFD0: { Copyright: "lab" } } })
    [format]()
    .toBuffer();
}

async function upload(jar: ScopedSessionJar, role: string, bytes: Buffer, name: string, mime: string, extra: Record<string, string> = {}) {
  const form = new FormData();
  form.set("file", new File([new Uint8Array(bytes)], name, { type: mime }));
  form.set("role", role);
  form.set("provenance", extra.provenance ?? "own-production");
  if (extra.licenseRef) form.set("licenseRef", extra.licenseRef);
  const encoded = new Request("http://x", { method: "POST", body: form });
  const body = await encoded.arrayBuffer();
  const base = makeScopedReq("/api/v1/admin/content/assets", { method: "POST", jar });
  const headers = new Headers(base.headers);
  headers.set("content-type", encoded.headers.get("content-type")!);
  headers.set("content-length", String(body.byteLength));
  return assetsRoute.POST(new NextRequest(base.url, { method: "POST", headers, body }));
}

async function call(fn: (req: NextRequest, ctx: ReturnType<typeof p>) => Promise<Response>, url: string, jar: ScopedSessionJar, id: string, method = "GET", body?: unknown) {
  const res = await fn(makeScopedReq(url, { method, jar, body }), p(id));
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Json };
}

describe("CMS persistente — fluxo editorial, maker-checker, auditoria e consumo pelo Player", () => {
  let dbFile = "";
  let assetDir = "";

  beforeEach(() => {
    dbFile = path.join(os.tmpdir(), `igc-cms-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    assetDir = fs.mkdtempSync(path.join(os.tmpdir(), "igc-cms-assets-"));
    process.env.IGC_CMS_ASSET_DIR = assetDir;
    resetDbForTests(dbFile);
    getDb();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(dbFile, { force: true });
    fs.rmSync(assetDir, { recursive: true, force: true });
    delete process.env.IGC_CMS_ASSET_DIR;
  });

  it("banner: rascunho → revisão → aprovação → publicação → nova versão → rollback, com histórico e Player só vendo PUBLISHED", async () => {
    const maker = await loginScoped("admin.one@lab.igaming.test");
    const checker = await loginScoped("admin.two@lab.igaming.test");

    const desktop = await upload(maker, "banner_desktop", await image(1600, 480), "hero-desk.png", "image/png");
    expect(desktop.status).toBe(201);
    const d = (await desktop.json()) as Json;
    expect(d.asset.had_metadata).toBe(1);
    expect(d.asset.variants.map((v: Json) => v.width)).toEqual([1280]);
    const again = await upload(maker, "banner_desktop", await image(1600, 480), "hero-desk.png", "image/png");
    expect(((await again.json()) as Json).deduplicated).toBe(true);
    const m = (await (await upload(maker, "banner_mobile", await image(800, 560, "jpeg"), "hero-mob.jpg", "image/jpeg")).json()) as Json;

    const payload = { kicker: "Coleção", headline: "Guardiões no catálogo", text: "Três grades novas para conhecer.", alt: "Guardiões em fundo esmeralda", desktopAssetId: d.asset.id, mobileAssetId: m.asset.id, ctaLabel: "Ver slots", ctaHref: "/catalog?cat=slots" };
    const created = await itemsRoute.POST(makeScopedReq("/api/v1/admin/content/items", { method: "POST", jar: maker, body: { type: "banner", title: "Hero guardiões", description: "Banner da home", position: 1, payload } }));
    expect(created.status).toBe(201);
    const id = ((await created.json()) as Json).item.id as string;
    const T = (jar: ScopedSessionJar, action: string, reason?: string) => call(transitionRoute.POST, `/api/v1/admin/content/items/${id}/transition`, jar, id, "POST", { action, reason });

    expect(publishedSnapshot(getDb()).items).toHaveLength(0);
    expect((await T(maker, "approve")).status).toBe(409); // ainda DRAFT
    expect((await T(maker, "submit")).status).toBe(200);
    const self = await T(maker, "approve");
    expect(self.status).toBe(403);
    expect(self.json.error.code).toBe("CMS_SELF_REVIEW_FORBIDDEN");
    expect((await T(checker, "publish")).status).toBe(409); // precisa APPROVED
    expect((await T(checker, "approve")).status).toBe(200);
    expect(publishedSnapshot(getDb()).items).toHaveLength(0); // aprovado ≠ publicado
    const pub = await T(checker, "publish");
    expect(pub.status).toBe(200);
    expect(pub.json.item.status).toBe("PUBLISHED");

    // Contrato interno do Player: só publicado; sem o segredo interno → 401.
    const internal = await publishedRoute.GET(makeScopedReq("/api/v1/internal/content/published", { scope: "PLAYER" }));
    const snap = (await internal.json()) as Json;
    expect(snap.items).toHaveLength(1);
    expect(snap.items[0].payload.headline).toBe("Guardiões no catálogo");
    expect((await publishedRoute.GET(new NextRequest("http://admin.localhost:3310/api/v1/internal/content/published"))).status).toBe(401);
    const img = await publicAssetRoute.GET(makeScopedReq(`/api/v1/internal/content/assets/${d.asset.id}?w=1280`, { scope: "PLAYER" }), p(d.asset.id));
    expect(img.status).toBe(200);
    expect(img.headers.get("content-type")).toBe("image/webp");
    expect((await sharp(Buffer.from(await img.arrayBuffer())).metadata()).exif).toBeUndefined();

    // Edição gera v2 em DRAFT; o Player continua vendo v1.
    const v2 = await call(itemRoute.PUT, `/api/v1/admin/content/items/${id}`, maker, id, "PUT", { title: "Hero guardiões", description: "Banner da home", position: 1, payload: { ...payload, headline: "Guardiões renovados" }, reason: "Ajuste de chamada" });
    expect(v2.status).toBe(200);
    expect(v2.json.item.versions[0]).toMatchObject({ version: 2, status: "DRAFT" });
    expect(publishedSnapshot(getDb()).items[0].payload.headline).toBe("Guardiões no catálogo");
    const diff = await diffRoute.GET(makeScopedReq(`/api/v1/admin/content/items/${id}/diff?from=1&to=2`, { jar: maker }), p(id));
    expect(((await diff.json()) as Json).changes).toEqual([{ field: "headline", before: "Guardiões no catálogo", after: "Guardiões renovados" }]);
    await T(maker, "submit");
    expect((await T(checker, "reject", "curto")).status).toBe(400);
    expect((await T(checker, "reject", "Texto fora do guia editorial")).json.item.versions[0].status).toBe("DRAFT");
    await T(maker, "submit");
    await T(checker, "approve");
    await T(checker, "publish");
    expect(publishedSnapshot(getDb()).items[0]).toMatchObject({ version: 2, payload: { headline: "Guardiões renovados" } });

    // Rollback = v3 baseada na v1, passa de novo pelo fluxo; histórico intacto.
    const rb = await call(rollbackRoute.POST, `/api/v1/admin/content/items/${id}/rollback`, maker, id, "POST", { toVersion: 1, reason: "Voltar ao texto aprovado anterior" });
    expect(rb.status).toBe(201);
    expect(rb.json.item.versions[0]).toMatchObject({ version: 3, status: "DRAFT", based_on_version: 1 });
    await T(maker, "submit");
    await T(checker, "approve");
    await T(checker, "publish");
    const detail = await call(itemRoute.GET, `/api/v1/admin/content/items/${id}`, maker, id);
    expect(detail.json.item.versions.map((v: Json) => `${v.version}:${v.status}`)).toEqual(["3:PUBLISHED", "2:ARCHIVED", "1:ARCHIVED"]);
    expect(publishedSnapshot(getDb()).items[0].payload.headline).toBe("Guardiões no catálogo");
    const actions = detail.json.history.map((h: Json) => h.action);
    expect(actions).toEqual(expect.arrayContaining(["CMS_CONTENT_CREATED", "CMS_APPROVE_DENIED", "CMS_VERSION_PUBLISHED", "CMS_VERSION_REJECTED", "CMS_ROLLBACK_DRAFT_CREATED"]));
    expect(detail.json.history.every((h: Json) => h.actor && h.created_at)).toBe(true);

    // Arquivamento tira do Player; justificativa obrigatória.
    expect((await T(checker, "archive", "curto")).status).toBe(400);
    expect((await T(checker, "archive", "Campanha institucional encerrada")).json.item.status).toBe("ARCHIVED");
    expect(publishedSnapshot(getDb()).items).toHaveLength(0);
    expect((await publicAssetRoute.GET(makeScopedReq(`/api/v1/internal/content/assets/${d.asset.id}?w=1280`, { scope: "PLAYER" }), p(d.asset.id))).status).toBe(404);
    expect(verifyAuditChain(getDb()).valid).toBe(true);
  });

  it("agendamento: versão publicada só aparece dentro da janela", async () => {
    const maker = await loginScoped("admin.one@lab.igaming.test");
    const checker = await loginScoped("admin.two@lab.igaming.test");
    const start = new Date(Date.now() + 3_600_000).toISOString();
    const res = await itemsRoute.POST(makeScopedReq("/api/v1/admin/content/items", { method: "POST", jar: maker, body: { type: "notice", title: "Aviso manutenção", position: 0, payload: { text: "Manutenção programada do ambiente de demonstração.", tone: "info" }, schedule: { startAt: start } } }));
    const id = ((await res.json()) as Json).item.id;
    for (const [jar, a] of [[maker, "submit"], [checker, "approve"], [checker, "publish"]] as const) await call(transitionRoute.POST, "/t", jar, id, "POST", { action: a });
    expect(publishedSnapshot(getDb()).items).toHaveLength(0);
    expect(publishedSnapshot(getDb(), new Date(Date.now() + 7_200_000)).items).toHaveLength(1);
  });

  it("validação server-side: HTML, script, promoção financeira, link externo e transições inválidas são recusados", async () => {
    const maker = await loginScoped("admin.one@lab.igaming.test");
    const bad = async (payload: Json, type = "notice") =>
      (await itemsRoute.POST(makeScopedReq("/api/v1/admin/content/items", { method: "POST", jar: maker, body: { type, title: "Teste", position: 0, payload } }))).status;
    expect(await bad({ text: "<script>alert(1)</script>", tone: "info" })).toBe(400);
    expect(await bad({ text: "Clique <b>aqui</b>", tone: "info" })).toBe(400);
    expect(await bad({ text: "Ganhe bônus no primeiro depósito", tone: "info" })).toBe(400);
    expect(await bad({ text: "Aviso institucional", tone: "info", href: "https://evil.example/x" })).toBe(400);
    expect(await bad({ text: "Aviso institucional", tone: "info", href: "//evil.example" })).toBe(400);
    expect(await bad({ text: "Aviso institucional", tone: "info", href: "javascript:alert(1)" })).toBe(400);
    expect(await bad({ text: "Aviso institucional", tone: "info", extra: "x" })).toBe(400);
    const brand = { tradeName: "Esmeralda Bet", primaryLogo: "wordmark", symbol: "symbol", wordmark: "wordmark", favicon: "symbol", primaryColor: "#10c27a", accentColor: "#d9b56a", tagline: "Demonstrações em créditos de laboratório" };
    expect(await bad({ ...brand, tradeName: "Outra Marca" }, "brand")).toBe(400);
    expect(await bad({ ...brand, primaryColor: "#ff0000" }, "brand")).toBe(400);
    expect(await bad({ ...brand, tagline: "x</style><style>body{display:none}" }, "brand")).toBe(400);
    expect(await bad(brand, "brand")).toBe(201);
    expect(await bad({ text: "Aviso institucional", tone: "info", href: "/catalog?cat=slots" })).toBe(201);
    expect(isAllowedInternalHref("/demos/crash")).toBe(false);
    expect(isAllowedInternalHref("/jogos/pg")).toBe(false);
  });

  it("uploads inválidos são recusados e auditados; capas exigem licença", async () => {
    const maker = await loginScoped("admin.one@lab.igaming.test");
    const png = await image(1600, 480);
    const status = async (...a: Parameters<typeof upload> extends [ScopedSessionJar, ...infer R] ? R : never) => (await upload(maker, ...a)).status;
    expect(await status("banner_desktop", png, "a.png", "image/jpeg")).toBe(400); // MIME divergente
    expect(await status("banner_desktop", png, "a.php.png", "image/png")).toBe(400); // nome executável
    expect(await status("banner_desktop", Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>".padEnd(2048)), "a.svg", "image/svg+xml")).toBe(400);
    expect(await status("banner_desktop", await image(800, 240), "small.png", "image/png")).toBe(400); // resolução
    expect(await status("banner_desktop", await image(1600, 1600), "square.png", "image/png")).toBe(400); // proporção
    expect(await status("banner_desktop", png, "pgsoft-hero.png", "image/png")).toBe(400); // quarentena
    expect(await status("cover", await image(600, 800), "capa.png", "image/png")).toBe(400); // sem licença
    expect(await status("cover", await image(600, 800), "capa.png", "image/png", { provenance: "licensed", licenseRef: "LIC-LAB-0001" })).toBe(201);
    const rejected = getDb().prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'CMS_ASSET_REJECTED'").get() as { n: number };
    expect(rejected.n).toBe(7);
  });

  it("acesso sem permissão é negado no servidor (fail-closed), inclusive para quem só revisa", async () => {
    const support = await loginScoped("support@lab.igaming.test");
    const security = await loginScoped("security@lab.igaming.test");
    const compliance = await loginScoped("compliance@lab.igaming.test");
    // Contrato V2: SUPPORT e SECURITY_ANALYST sem admin:content:*; COMPLIANCE lê e publica, mas não escreve.
    expect((await itemsRoute.GET(makeScopedReq("/api/v1/admin/content/items", { jar: support }))).status).toBe(403);
    expect((await itemsRoute.GET(makeScopedReq("/api/v1/admin/content/items", { jar: security }))).status).toBe(403);
    expect((await itemsRoute.GET(makeScopedReq("/api/v1/admin/content/items", { jar: compliance }))).status).toBe(200);
    const create = await itemsRoute.POST(makeScopedReq("/api/v1/admin/content/items", { method: "POST", jar: compliance, body: { type: "notice", title: "Teste", position: 0, payload: { text: "Aviso institucional", tone: "info" } } }));
    expect(create.status).toBe(403);
    expect((await itemsRoute.GET(makeScopedReq("/api/v1/admin/content/items"))).status).toBe(401);
  });

  it("revogação (segurança/privacidade/licença) desliga a imagem na origem, tira o item do Player e impede reuso, sem apagar histórico", async () => {
    const maker = await loginScoped("admin.one@lab.igaming.test");
    const checker = await loginScoped("admin.two@lab.igaming.test");
    const compliance = await loginScoped("compliance@lab.igaming.test");
    const d = (await (await upload(maker, "banner_desktop", await image(1600, 480), "rev-desk.png", "image/png")).json()) as Json;
    const m = (await (await upload(maker, "banner_mobile", await image(800, 560), "rev-mob.png", "image/png")).json()) as Json;
    const payload = { kicker: "Coleção", headline: "Revogável", text: "Banner de teste.", alt: "Fundo esmeralda", desktopAssetId: d.asset.id, mobileAssetId: m.asset.id, ctaLabel: "Ver slots", ctaHref: "/catalog?cat=slots" };
    const id = ((await (await itemsRoute.POST(makeScopedReq("/api/v1/admin/content/items", { method: "POST", jar: maker, body: { type: "banner", title: "Rev", description: "x", position: 1, payload } }))).json()) as Json).item.id as string;
    const T = (jar: ScopedSessionJar, action: string) => call(transitionRoute.POST, `/x/${id}/transition`, jar, id, "POST", { action });
    await T(maker, "submit"); await T(checker, "approve"); await T(checker, "publish");
    const origin = () => publicAssetRoute.GET(makeScopedReq(`/api/v1/internal/content/assets/${d.asset.id}?w=1280`, { scope: "PLAYER" }), p(d.asset.id));
    expect((await origin()).status).toBe(200);

    const revoke = (jar: ScopedSessionJar, body: unknown) => call(assetIdRoute.POST, `/api/v1/admin/content/assets/${d.asset.id}`, jar, d.asset.id, "POST", body);
    expect((await revoke(compliance, { reason: "LICENSE", justification: "Licença da imagem expirou" })).status).toBe(403); // sem admin:content:archive
    expect((await revoke(maker, { reason: "OUTRO", justification: "Licença da imagem expirou" })).status).toBe(400);
    const ok = await revoke(maker, { reason: "LICENSE", justification: "Licença da imagem expirou" });
    expect(ok.status).toBe(200);
    expect((await revoke(maker, { reason: "LICENSE", justification: "Licença da imagem expirou" })).status).toBe(409);

    expect((await origin()).status).toBe(404); // desligada na origem
    expect(publishedSnapshot(getDb()).items).toHaveLength(0); // item sai inteiro: sem imagem quebrada no Player
    const reuse = await itemsRoute.POST(makeScopedReq("/api/v1/admin/content/items", { method: "POST", jar: maker, body: { type: "banner", title: "Reuso", description: "x", position: 2, payload } }));
    expect(reuse.status).toBe(400);
    expect(((await reuse.json()) as Json).error.code).toBe("CMS_ASSET_REVOKED");
    expect(listOrphanAssets(getDb(), new Date(Date.now() + 30 * 86_400_000)).map((a) => a.id)).not.toContain(d.asset.id);
    expect(getDb().prepare("SELECT COUNT(*) AS n FROM cms_versions WHERE item_id = ?").get(id)).toEqual({ n: 1 }); // histórico intacto
    expect(getDb().prepare("SELECT actor_id FROM audit_logs WHERE action = 'CMS_ASSET_REVOKED'").all()).toEqual([{ actor_id: maker.userId }]);
  });

  it("órfãos: só imagens não referenciadas e mais velhas que a carência são removidas", async () => {
    const maker = await loginScoped("admin.one@lab.igaming.test");
    const a = (await (await upload(maker, "banner_desktop", await image(1600, 480), "orfa.png", "image/png")).json()) as Json;
    const future = new Date(Date.now() + 8 * 86_400_000);
    expect(listOrphanAssets(getDb())).toHaveLength(0);
    expect(purgeOrphanAssets(getDb(), future)).toEqual([a.asset.id]);
    expect(fs.readdirSync(assetDir)).toHaveLength(0);
  });

  it("allowlist de demos do CMS espelha as 15 demos AVAILABLE_DEMO da governança de catálogo", () => {
    const page = fs.readFileSync(path.join(process.cwd(), "src/app/backoffice/catalog/page.tsx"), "utf8");
    const available = [...page.matchAll(/route: "([^"]+)",\n[^\n]*\n\s*status: "AVAILABLE_DEMO"/g)].map((m) => m[1]);
    expect(available).toEqual([...AUTHORIZED_DEMO_ROUTES]);
  });
});
