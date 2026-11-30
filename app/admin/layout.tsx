import { forbidden, redirect } from "next/navigation";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/server/auth";
import { AdminShell } from "@/components/admin/AdminShell";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// Belt-and-suspenders: middleware.ts already gates /admin/:path* at the edge,
// but every admin page/layout re-checks the session here too, so a change or
// bypass in middleware can't expose admin UI on its own.
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/admin");
  }
  if (user.role !== "admin") {
    forbidden();
  }

  return <AdminShell>{children}</AdminShell>;
}
