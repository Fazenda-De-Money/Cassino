#!/usr/bin/env node
/**
 * Proxy reverso privado mTLS local em loopback exclusivo (127.0.0.1:4423 -> 127.0.0.1:14423).
 * Implementação de homologação local; NÃO equivale a VPN/Zero Trust operacional de borda.
 */
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import { TLSSocket } from "node:tls";

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1"]);
const listenHost = (process.env.ADMIN_PROXY_HOST || "127.0.0.1").trim();
const listenPort = Number(process.env.ADMIN_PROXY_PORT || "4423");
const upstreamUrl = new URL(process.env.ADMIN_PROXY_UPSTREAM || "http://127.0.0.1:14423");
const sharedSecret = (process.env.IGC_ADMIN_PROXY_SHARED_SECRET || "").trim();
const caPath = process.env.ADMIN_PROXY_CA_CERT || "";
const certPath = process.env.ADMIN_PROXY_SERVER_CERT || "";
const keyPath = process.env.ADMIN_PROXY_SERVER_KEY || "";
const revokedFile = process.env.ADMIN_PROXY_REVOKED_SERIALS || "";

if (!LOOPBACK.has(listenHost) || !LOOPBACK.has(upstreamUrl.hostname)) {
  throw new Error("ADMIN_PROXY_NON_LOOPBACK_FORBIDDEN");
}
if (sharedSecret.length < 32) {
  throw new Error("IGC_ADMIN_PROXY_SHARED_SECRET_MISSING_OR_SHORT");
}

function loadRevokedSerials() {
  if (!revokedFile || !fs.existsSync(revokedFile)) return new Set();
  try {
    const parsed = JSON.parse(fs.readFileSync(revokedFile, "utf8"));
    return new Set((Array.isArray(parsed) ? parsed : []).map((s) => String(s).trim().toUpperCase()));
  } catch {
    return new Set();
  }
}

const server = https.createServer(
  {
    ca: fs.readFileSync(caPath),
    cert: fs.readFileSync(certPath),
    key: fs.readFileSync(keyPath),
    requestCert: true,
    rejectUnauthorized: true,
    minVersion: "TLSv1.3",
  },
  (req, res) => {
    const sock = req.socket;
    const cert = sock instanceof TLSSocket ? sock.getPeerCertificate(false) : null;
    if (!(sock instanceof TLSSocket) || !sock.authorized || !cert || !cert.fingerprint256) {
      res.writeHead(403, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { code: "MTLS_CERT_REQUIRED", message: "Certificado cliente mTLS inválido." } }));
      return;
    }

    const serial = String(cert.serialNumber || "").trim().toUpperCase();
    if (loadRevokedSerials().has(serial)) {
      res.writeHead(403, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { code: "CERT_REVOKED", message: "Certificado cliente revogado no perímetro local." } }));
      return;
    }

    const fwdHeaders = {};
    for (const [k, v] of Object.entries(req.headers)) {
      const lk = k.toLowerCase();
      if (lk.startsWith("x-corezero-admin-proxy-") || lk.startsWith("x-corezero-mtls-")) continue;
      if (v !== undefined) fwdHeaders[k] = v;
    }
    fwdHeaders["x-corezero-admin-proxy-auth"] = sharedSecret;
    fwdHeaders["x-corezero-mtls-subject"] = String(cert.subject?.CN || "unknown-admin-cert");
    fwdHeaders["x-corezero-mtls-fingerprint"] = String(cert.fingerprint256);
    fwdHeaders["x-forwarded-proto"] = "https";
    fwdHeaders["x-forwarded-host"] = req.headers.host || `${listenHost}:${listenPort}`;

    const upstreamReq = http.request(
      {
        hostname: upstreamUrl.hostname,
        port: Number(upstreamUrl.port || 80),
        path: req.url || "/",
        method: req.method || "GET",
        headers: fwdHeaders,
      },
      (upstreamRes) => {
        res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
        upstreamRes.pipe(res);
      },
    );
    upstreamReq.on("error", () => {
      if (!res.headersSent) res.writeHead(502, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { code: "UPSTREAM_UNAVAILABLE", message: "Backend administrativo indisponível." } }));
    });
    req.pipe(upstreamReq);
  },
);

server.listen(listenPort, listenHost, () => {
  console.log(`ADMIN_MTLS_PROXY_LISTENING=https://${listenHost}:${listenPort}->${upstreamUrl.origin}`);
});
