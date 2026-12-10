import { NextRequest, NextResponse } from "next/server";
import { buildBackofficeCsp, generateCspNonce } from "@/lib/security/csp";

// Proxy otimista para UX de redirecionamento e injeção de nonce CSP por requisição.
// Verificação real de sessão/RBAC/ABAC/CSRF ocorre nos Route Handlers / DAL.
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const nonce = generateCspNonce();
  const csp = buildBackofficeCsp(nonce, { isDev: process.env.NODE_ENV !== "production" });

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const hasSessionCookie = Boolean(req.cookies.get("cz_admin_access")?.value);
  if (pathname.startsWith("/backoffice") && !hasSessionCookie) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    url.searchParams.set("reason", "session_expired");
    const redirectRes = NextResponse.redirect(url);
    redirectRes.headers.set("Content-Security-Policy", csp);
    return redirectRes;
  }

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico).*)"],
};
