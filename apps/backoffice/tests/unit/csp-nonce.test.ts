import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { buildBackofficeCsp, generateCspNonce } from "@/lib/security/csp";
import { proxy as backofficeProxy } from "@/proxy";

describe("RR-08 — endurecimento CSP com nonces por requisição", () => {
  it("gera nonces CSPRNG únicos e remove unsafe-inline de script-src", () => {
    const n1 = generateCspNonce();
    const n2 = generateCspNonce();
    expect(n1).not.toBe(n2);
    expect(Buffer.from(n1, "base64").length).toBe(16);

    const csp = buildBackofficeCsp(n1, { isDev: false });
    expect(csp).toContain(`script-src 'self' 'nonce-${n1}' 'strict-dynamic'`);
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it("proxy injeta Content-Security-Policy com nonce distinto por request e mantém redirect /backoffice", () => {
    const r1 = backofficeProxy(new NextRequest("http://admin.localhost/login"));
    const r2 = backofficeProxy(new NextRequest("http://admin.localhost/login"));
    const c1 = r1.headers.get("content-security-policy") || "";
    const c2 = r2.headers.get("content-security-policy") || "";
    expect(c1).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(c1).not.toBe(c2);

    const redir = backofficeProxy(new NextRequest("http://admin.localhost/backoffice/users"));
    expect(redir.status).toBe(307);
    expect(redir.headers.get("content-security-policy")).toMatch(/'nonce-/);
  });
});
