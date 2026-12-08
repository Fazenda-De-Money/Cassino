#!/usr/bin/env node
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, "public");
const HOST = "127.0.0.1";
const PORT = Number(process.env.EDITORIAL_PORT || 4120);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml; charset=utf-8",
  ".ico": "image/x-icon",
};

const catalog = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, "data/catalog-registry.json"), "utf8"));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "asset-manifest.json"), "utf8"));

const state = {
  loggedIn: true,
  favorites: ["touro-obsidiana", "lebre-de-jade", "roleta"],
  profile: { displayName: "Visitante Homologação", handle: "homolog.t1@sintetico.local", locale: "pt-BR" },
  preferences: { language: "pt-BR", audioEnabled: false, reducedMotion: false },
  privacy: { securityAlerts: true, auditDigest: true, usageTelemetry: false },
  responsibleUse: { sessionReminderMinutes: 30, dailyCapMinutes: 90, breakEnabled: true },
  security: {
    mfaStatus: "TOTP ativo (PAM homologação)",
    lastVerifiedAt: "2026-12-07T22:15:00-03:00",
    sessions: [
      { id: "sess-atual", label: "Sessão atual · Navegador local", location: "127.0.0.1", current: true, activeAt: "2026-12-07T23:25:00-03:00" },
      { id: "sess-mobile-lab", label: "Dispositivo de validação · Mobile 390px", location: "127.0.0.1", current: false, activeAt: "2026-12-07T21:40:00-03:00" },
    ],
  },
  notifications: [
    { id: "n1", title: "Ambiente privado de homologação", detail: "Demonstrações isoladas sem movimentação de dinheiro real.", category: "Sistema", createdAt: "2026-12-07T23:10:00-03:00", read: false },
    { id: "n2", title: "Sessão protegida com MFA", detail: "Autenticação PAM e cookies HttpOnly preservados.", category: "Segurança", createdAt: "2026-12-07T22:15:00-03:00", read: false },
    { id: "n3", title: "Auditoria artística 20A", detail: "6 capas originais integradas; Dragão de Jade aguardando T4.", category: "Catálogo", createdAt: "2026-12-07T21:50:00-03:00", read: true },
  ],
  history: [
    { id: "h1", type: "demo", title: "Acesso à demo Touro Obsidiana", detail: "Palco local sintético · zero aposta real", at: "2026-12-07T23:18:00-03:00" },
    { id: "h2", type: "security", title: "Verificação de sessão PAM", detail: "Sessão sintética confirmada", at: "2026-12-07T22:15:00-03:00" },
    { id: "h3", type: "demo", title: "Acesso ao simulador Roleta Europeia", detail: "CATALOG_V1 · leitura determinística", at: "2026-12-07T21:55:00-03:00" },
    { id: "h4", type: "preferences", title: "Áudio configurado como explícito", detail: "Som inicial desligado por padrão", at: "2026-12-07T21:30:00-03:00" },
    { id: "h5", type: "demo", title: "Acesso ao simulador Dado D6", detail: "CATALOG_V1 · face equiprovável 1..6", at: "2026-12-07T21:10:00-03:00" },
  ],
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
      if (raw.length > 65536) reject(new Error("Payload excedido"));
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("JSON inválido"));
      }
    });
    req.on("error", reject);
  });
}

function setSecurityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'");
}

const server = http.createServer(async (req, res) => {
  setSecurityHeaders(res);
  const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);
  const p = url.pathname;

  if (req.headers["x-simulate-error"] === "1" && p.startsWith("/api/")) {
    return sendJson(res, 503, { error: "Falha simulada em homologação; estado restaurado." });
  }

  try {
    if (p === "/api/health" && req.method === "GET") return sendJson(res, 200, { ok: true, scope: "editorial-20a" });
    if (p === "/api/catalog" && req.method === "GET") return sendJson(res, 200, { ...catalog, manifestSummary: { assets: manifest.assets.length, references: manifest.references.length } });
    if (p === "/api/favorites" && req.method === "GET") return sendJson(res, 200, { favorites: state.favorites });
    if (p === "/api/favorites" && req.method === "POST") {
      const { slug } = await readBody(req);
      if (!catalog.games.some((g) => g.slug === slug)) return sendJson(res, 404, { error: "Título inválido." });
      const idx = state.favorites.indexOf(slug);
      if (idx >= 0) state.favorites.splice(idx, 1);
      else state.favorites.unshift(slug);
      return sendJson(res, 200, { favorites: state.favorites, isFavorite: idx < 0 });
    }
    if (p === "/api/account/state" && req.method === "GET") {
      const unreadCount = state.notifications.filter((n) => !n.read).length;
      return sendJson(res, 200, { ...state, unreadCount });
    }
    if (p === "/api/account/profile" && req.method === "PATCH") {
      const { displayName, locale } = await readBody(req);
      const clean = String(displayName || "").trim();
      if (clean.length < 3 || clean.length > 48) return sendJson(res, 400, { error: "Nome deve ter entre 3 e 48 caracteres." });
      state.profile.displayName = clean;
      if (locale === "pt-BR" || locale === "en-US") state.profile.locale = locale;
      state.history.unshift({ id: `h${Date.now()}`, type: "profile", title: "Perfil sintético atualizado", detail: clean, at: new Date().toISOString() });
      return sendJson(res, 200, { profile: state.profile });
    }
    if (p === "/api/account/preferences" && req.method === "PATCH") {
      const body = await readBody(req);
      if (typeof body.audioEnabled === "boolean") state.preferences.audioEnabled = body.audioEnabled;
      if (typeof body.reducedMotion === "boolean") state.preferences.reducedMotion = body.reducedMotion;
      if (body.language === "pt-BR" || body.language === "en-US") state.preferences.language = body.language;
      return sendJson(res, 200, { preferences: state.preferences });
    }
    if (p === "/api/account/privacy" && req.method === "PATCH") {
      const body = await readBody(req);
      for (const k of ["securityAlerts", "auditDigest", "usageTelemetry"]) {
        if (typeof body[k] === "boolean") state.privacy[k] = body[k];
      }
      return sendJson(res, 200, { privacy: state.privacy });
    }
    if (p === "/api/account/responsible-use" && req.method === "PATCH") {
      const body = await readBody(req);
      if (typeof body.breakEnabled === "boolean") state.responsibleUse.breakEnabled = body.breakEnabled;
      const rem = Number(body.sessionReminderMinutes);
      const cap = Number(body.dailyCapMinutes);
      if (Number.isInteger(rem) && rem >= 15 && rem <= 120) state.responsibleUse.sessionReminderMinutes = rem;
      if (Number.isInteger(cap) && cap >= 30 && cap <= 240) state.responsibleUse.dailyCapMinutes = cap;
      return sendJson(res, 200, { responsibleUse: state.responsibleUse });
    }
    if (p === "/api/account/revoke-session" && req.method === "POST") {
      const { sessionId } = await readBody(req);
      const target = state.security.sessions.find((s) => s.id === sessionId);
      if (!target || target.current) return sendJson(res, 400, { error: "Sessão não pode ser revogada." });
      state.security.sessions = state.security.sessions.filter((s) => s.id !== sessionId);
      state.history.unshift({ id: `h${Date.now()}`, type: "security", title: "Sessão secundária revogada", detail: target.label, at: new Date().toISOString() });
      return sendJson(res, 200, { sessions: state.security.sessions });
    }
    if (p === "/api/account/notifications/read" && req.method === "POST") {
      const { id, all } = await readBody(req);
      state.notifications.forEach((n) => {
        if (all || n.id === id) n.read = true;
      });
      return sendJson(res, 200, { notifications: state.notifications, unreadCount: state.notifications.filter((n) => !n.read).length });
    }
    if (p === "/api/account/logout" && req.method === "POST") {
      state.loggedIn = false;
      state.history.unshift({ id: `h${Date.now()}`, type: "security", title: "Sessão encerrada", detail: "Saída explícita na Central da Conta", at: new Date().toISOString() });
      return sendJson(res, 200, { loggedIn: false });
    }
    if (p === "/api/account/login-synthetic" && req.method === "POST") {
      state.loggedIn = true;
      state.history.unshift({ id: `h${Date.now()}`, type: "security", title: "Entrada com identidade sintética", detail: state.profile.handle, at: new Date().toISOString() });
      return sendJson(res, 200, { loggedIn: true });
    }
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }

  const normalized = path.normalize(p === "/" ? "/index.html" : p).replace(/^(\.\.[/\\])+/, "");
  const candidate = path.join(PUBLIC_DIR, normalized);
  if (candidate.startsWith(PUBLIC_DIR) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    const ext = path.extname(candidate);
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": ext === ".html" ? "no-store" : "public, max-age=3600" });
    return fs.createReadStream(candidate).pipe(res);
  }
  if (!path.extname(p)) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    return fs.createReadStream(path.join(PUBLIC_DIR, "index.html")).pipe(res);
  }
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Recurso não encontrado");
});

server.listen(PORT, HOST, () => console.log(`EDITORIAL_20A_READY http://${HOST}:${PORT}`));
