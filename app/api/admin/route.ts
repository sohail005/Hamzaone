import { getKV, getWorkerEnv } from "@/lib/server/kv";
import { getAdminResource, getAllAdminResources, isAdminResource } from "@/lib/server/admin-store";
import { requireAdmin } from "@/lib/server/require-admin";

export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;

  const env = await getWorkerEnv();
  const kv = getKV(env, "DATA_KV");
  if (!kv) {
    return Response.json({ error: "Admin storage is not configured." }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const resource = searchParams.get("resource") ?? "all";

  try {
    if (resource === "all") {
      const all = await getAllAdminResources(kv);
      return Response.json({
        customers: all.customers,
        coupons: all.coupons,
        payments: all.payments,
        production: all.production,
        inventory: all.inventory,
        newsletter: all.newsletter,
      });
    }

    if (!isAdminResource(resource)) {
      return Response.json({ error: "Unknown resource" }, { status: 400 });
    }

    const value = await getAdminResource(kv, resource);
    return Response.json({ [resource]: value });
  } catch (error) {
    console.error("Failed to load admin resource", error);
    return Response.json({ error: "Could not load admin data." }, { status: 500 });
  }
}
