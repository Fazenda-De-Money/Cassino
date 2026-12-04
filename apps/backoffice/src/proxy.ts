import { NextRequest, NextResponse } from "next/server";

// Proxy otimista apenas para UX de redirecionamento.
// Toda verificação real de autenticação, sessão, RBAC/ABAC e ownership ocorre nos Route Handlers / DAL.
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSessionCookie = Boolean(req.cookies.get("cz_admin_access")?.value);

  if (pathname.startsWith("/backoffice") && !hasSessionCookie) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    url.searchParams.set("reason", "session_expired");
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/backoffice/:path*"],
};
