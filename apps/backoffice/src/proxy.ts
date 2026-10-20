import { NextRequest, NextResponse } from "next/server";

// Proxy otimista apenas para UX de redirecionamento.
// Toda verificação real de autenticação, sessão, RBAC/ABAC e ownership ocorre nos Route Handlers / DAL.
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSessionCookie = Boolean(req.cookies.get("igc_access")?.value);

  if ((pathname.startsWith("/backoffice") || pathname.startsWith("/player")) && !hasSessionCookie) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/backoffice/:path*", "/player/:path*"],
};
