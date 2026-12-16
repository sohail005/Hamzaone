import { NextResponse, type NextRequest } from "next/server";
import { checkRateLimit, isAllowedOriginHost, SESSION_COOKIE } from "@/lib/server/auth";
import { getKV, getWorkerEnv } from "@/lib/server/kv";

// Global per-IP cap applied to every /api/* request, regardless of route —
// this is the backstop so no endpoint can ever ship without rate limiting.
// Sensitive endpoints (login, register, ...) additionally call
// checkRateLimit themselves with tighter, action-specific limits; this one
// is deliberately generous since it has to accommodate every route at once,
// including pages that fan out into several API calls on load.
const GLOBAL_API_RATE_LIMIT = 180;

// Razorpay posts this from its own servers with a signed payload (verified
// inside the route itself) — a missed webhook breaks order fulfillment, so
// it's excluded from the shared per-IP bucket and the CSRF origin check
// rather than risking it being starved or rejected for carrying no
// browser-style Origin header.
const CROSS_ORIGIN_EXEMPT_PATHS = ["/api/payments/webhook"];

// These /api/admin/* routes' GET handlers are deliberately public (no
// requireAdmin call — see each route's own comment) because the storefront
// itself needs them unauthenticated: store-settings for cart/checkout
// shipping rates and theming, home-settings for the homepage, and
// custom-creation-categories for the public custom-creations form. Without
// this list, every anonymous (logged-out) request to them hit the blanket
// "no session -> 401" rule below before ever reaching the route handler,
// silently breaking shipping-rate lookups etc. for logged-out shoppers while
// working fine for anyone with a session cookie — the inconsistency this was
// built to flag. Only GET is exempted; PATCH/POST on these same paths still
// require a session and are further gated by requireAdmin in the handler.
const PUBLIC_ADMIN_GET_PATHS = ["/api/admin/store-settings", "/api/admin/home-settings", "/api/admin/custom-creation-categories"];

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

async function isGloballyRateLimited(request: NextRequest, env: Awaited<ReturnType<typeof getWorkerEnv>>) {
  if (CROSS_ORIGIN_EXEMPT_PATHS.includes(request.nextUrl.pathname)) return false;

  try {
    const kv = getKV(env, "AUTH_KV");
    if (!kv) return false; // fail open — a misconfigured KV binding shouldn't take the whole API down
    const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
    const allowed = await checkRateLimit(kv, `global-api:${ip}`, GLOBAL_API_RATE_LIMIT);
    return !allowed;
  } catch (error) {
    console.error("Global API rate limit check failed.", error);
    return false;
  }
}

// CSRF defense: for any state-changing request, the browser-sent Origin (or,
// failing that, Referer) must match our own origin or an explicitly
// configured one. A request with neither header is not a browser-driven
// cross-site forgery in the first place (those always carry one), so it's
// let through rather than breaking non-browser/server-to-server callers.
function isCrossSiteForgery(request: NextRequest, env: { ALLOWED_ORIGINS?: unknown }) {
  if (SAFE_METHODS.has(request.method)) return false;
  if (CROSS_ORIGIN_EXEMPT_PATHS.includes(request.nextUrl.pathname)) return false;

  const selfOrigin = request.nextUrl.origin;
  const origin = request.headers.get("Origin");
  if (origin) return origin !== selfOrigin && !isAllowedOriginHost(origin, env);

  const referer = request.headers.get("Referer");
  if (referer) {
    try {
      const refererOrigin = new URL(referer).origin;
      return refererOrigin !== selfOrigin && !isAllowedOriginHost(refererOrigin, env);
    } catch {
      return true; // unparseable Referer — treat as untrusted
    }
  }

  return false;
}

function buildSecurityHeaders(nonce: string) {
  // 'unsafe-eval' is only needed for Next.js dev-mode debugging features
  // (eval() is used to reconstruct call stacks from a different environment);
  // production builds never rely on it, so it's left out there.
  const devEval = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-inline'${devEval} https:`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://hamzaone.pages.dev https://images.unsplash.com",
    "font-src 'self' data:",
    "connect-src 'self' https://*.razorpay.com",
    "frame-src https://*.razorpay.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");

  return {
    "Content-Security-Policy": csp,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(self)",
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  };
}

function withSecurityHeaders(response: NextResponse, nonce: string) {
  for (const [key, value] of Object.entries(buildSecurityHeaders(nonce))) {
    response.headers.set(key, value);
  }
  return response;
}

// Only checks that a session cookie is present — this runs on every matched
// request, so the actual KV lookup/role check happens in the page/route
// handler instead of here to avoid a KV round-trip per request. For
// /api/admin/*, the role check (401 vs 403) is likewise left to
// lib/server/require-admin.ts inside each route handler — see that file and
// app/admin/layout.tsx for the authoritative, defense-in-depth checks this
// is only a fast-path optimization for.
export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isApi = pathname.startsWith("/api/");

  // Every response gets a fresh nonce; Next.js auto-applies it to the
  // framework's own inline hydration scripts once it's forwarded on the
  // request headers and present in the CSP header on the response — see
  // https://nextjs.org/docs/app/guides/content-security-policy.
  const nonce = crypto.randomUUID().replace(/-/g, "");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  const nextInit = { request: { headers: requestHeaders } };

  if (isApi) {
    const env = await getWorkerEnv();

    if (isCrossSiteForgery(request, env)) {
      return withSecurityHeaders(
        NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 }),
        nonce,
      );
    }

    if (await isGloballyRateLimited(request, env)) {
      return withSecurityHeaders(
        NextResponse.json(
          { error: "Too many requests. Please try again shortly." },
          { status: 429, headers: { "Retry-After": "60" } },
        ),
        nonce,
      );
    }
  }

  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
  if (hasSession) return withSecurityHeaders(NextResponse.next(nextInit), nonce);

  if (pathname.startsWith("/api/admin")) {
    if (request.method === "GET" && PUBLIC_ADMIN_GET_PATHS.includes(pathname)) {
      return withSecurityHeaders(NextResponse.next(nextInit), nonce);
    }
    return withSecurityHeaders(NextResponse.json({ error: "Unauthorized." }, { status: 401 }), nonce);
  }

  if (isApi) {
    return withSecurityHeaders(NextResponse.next(nextInit), nonce);
  }

  if (pathname.startsWith("/account") || pathname.startsWith("/admin")) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return withSecurityHeaders(NextResponse.redirect(loginUrl), nonce);
  }

  return withSecurityHeaders(NextResponse.next(nextInit), nonce);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
