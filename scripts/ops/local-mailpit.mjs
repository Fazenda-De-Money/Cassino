#!/usr/bin/env node
// Servidor SMTP + API HTTP local compatível com Mailpit (loopback exclusivo).
// Sem envio externo, sem credenciais reais; armazena até 200 mensagens em memória para homologação.
import crypto from "node:crypto";
import http from "node:http";
import net from "node:net";

const HOST = "127.0.0.1";
const SMTP_PORT = Number(process.env.LOCAL_MAILPIT_SMTP_PORT ?? 18685);
const HTTP_PORT = Number(process.env.LOCAL_MAILPIT_HTTP_PORT ?? 18686);
const MAX_MESSAGES = 200;

const messages = [];

function parseEmail(raw, from, to) {
  const splitIdx = raw.indexOf("\r\n\r\n");
  const head = splitIdx >= 0 ? raw.slice(0, splitIdx) : raw;
  const text = splitIdx >= 0 ? raw.slice(splitIdx + 4) : "";
  const subjMatch = /^Subject:\s*(.+)$/im.exec(head);
  return {
    ID: crypto.randomUUID(),
    From: { Address: from },
    To: to.map((addr) => ({ Address: addr })),
    Subject: subjMatch ? subjMatch[1].trim() : "",
    Text: text.replace(/^\.\./gm, "."),
    Created: new Date().toISOString(),
  };
}

const smtpServer = net.createServer((sock) => {
  let buf = "";
  let inData = false;
  let mailFrom = "";
  let rcptTo = [];
  let dataLines = [];

  sock.write("220 localhost Mailpit-Compatible Local SMTP Ready\r\n");
  sock.on("error", () => {});
  sock.on("data", (chunk) => {
    buf += chunk.toString("utf8");
    let nl;
    while ((nl = buf.indexOf("\r\n")) !== -1) {
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 2);
      if (inData) {
        if (line === ".") {
          inData = false;
          messages.unshift(parseEmail(dataLines.join("\r\n"), mailFrom, rcptTo));
          if (messages.length > MAX_MESSAGES) messages.length = MAX_MESSAGES;
          dataLines = [];
          mailFrom = "";
          rcptTo = [];
          sock.write("250 2.0.0 Ok: queued locally\r\n");
        } else {
          dataLines.push(line);
        }
        continue;
      }
      const upper = line.toUpperCase();
      if (upper.startsWith("EHLO ") || upper.startsWith("HELO ")) {
        sock.write("250-localhost\r\n250 SIZE 1048576\r\n");
      } else if (upper.startsWith("MAIL FROM:")) {
        mailFrom = line.slice(10).replace(/[<>]/g, "").trim();
        sock.write("250 2.1.0 Ok\r\n");
      } else if (upper.startsWith("RCPT TO:")) {
        rcptTo.push(line.slice(8).replace(/[<>]/g, "").trim());
        sock.write("250 2.1.5 Ok\r\n");
      } else if (upper === "DATA") {
        inData = true;
        dataLines = [];
        sock.write("354 End data with <CR><LF>.<CR><LF>\r\n");
      } else if (upper === "RSET") {
        mailFrom = "";
        rcptTo = [];
        sock.write("250 2.0.0 Ok\r\n");
      } else if (upper === "QUIT") {
        sock.write("221 2.0.0 Bye\r\n");
        sock.end();
      } else {
        sock.write("502 Command not implemented\r\n");
      }
    }
  });
});

const httpServer = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://${HOST}:${HTTP_PORT}`);
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  if (req.method === "GET" && url.pathname === "/healthz") {
    res.end(JSON.stringify({ ok: true, service: "local-mailpit-smtp", messages: messages.length }));
    return;
  }
  if (req.method === "GET" && url.pathname === "/api/v1/messages") {
    res.end(JSON.stringify({ total: messages.length, messages }));
    return;
  }
  if (req.method === "GET" && url.pathname.startsWith("/api/v1/message/")) {
    const id = url.pathname.slice("/api/v1/message/".length);
    const found = messages.find((m) => m.ID === id);
    if (!found) {
      res.statusCode = 404;
      res.end(JSON.stringify({ error: "MESSAGE_NOT_FOUND" }));
      return;
    }
    res.end(JSON.stringify(found));
    return;
  }
  if (req.method === "DELETE" && url.pathname === "/api/v1/messages") {
    messages.length = 0;
    res.end(JSON.stringify({ deleted: true }));
    return;
  }
  res.statusCode = 404;
  res.end(JSON.stringify({ error: "NOT_FOUND" }));
});

smtpServer.listen(SMTP_PORT, HOST);
httpServer.listen(HTTP_PORT, HOST);
console.log(JSON.stringify({ ok: true, smtp: `${HOST}:${SMTP_PORT}`, http: `http://${HOST}:${HTTP_PORT}` }));
