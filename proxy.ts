import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/server/auth";

// Only checks that a session cookie is present — this runs on every matched
// request, so the actual KV lookup/role check happens in the page/route
// handler instead of here to avoid a KV round-trip per request. For
// /api/admin/*, the role check (401 vs 403) is likewise left to
// lib/server/require-admin.ts inside each route handler — see that file and
// app/admin/layout.tsx for the authoritative, defense-in-depth checks this
// is only a fast-path optimization for.
export function proxy(request: NextRequest) {
  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
  if (hasSession) return NextResponse.next();

  if (request.nextUrl.pathname.startsWith("/api/admin")) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/account/:path*", "/admin/:path*", "/api/admin/:path*"],
};
