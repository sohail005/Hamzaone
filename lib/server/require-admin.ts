import { forbidden, redirect } from "next/navigation";
import { getAuthKV, getCurrentUser, getUserFromRequestCookie, type AuthUser } from "./auth";

// Route Handlers: call with the incoming Request, forward the Response if one comes back.
//   const admin = await requireAdmin(request);
//   if (admin instanceof Response) return admin;
export async function requireAdmin(request: Request): Promise<AuthUser | Response> {
  const authKv = await getAuthKV();
  const user = authKv ? await getUserFromRequestCookie(authKv, request) : null;
  if (!user) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (user.role !== "admin") {
    return Response.json({ error: "Forbidden." }, { status: 403 });
  }
  return user;
}

// Server Components, layouts and Server Actions: throws Next's redirect/forbidden
// navigation signals instead of returning a value, so callers don't need to branch.
export async function requireAdminUser(): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/admin");
  }
  if (user.role !== "admin") {
    forbidden();
  }
  return user;
}
