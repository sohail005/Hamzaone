import { getKV, getWorkerEnv } from "@/lib/server/kv";
import { listCheckoutIntents } from "@/lib/server/orders-store";
import { requireAdmin } from "@/lib/server/require-admin";

// Checkout intents (lib/server/orders-store.ts) are deliberately kept out of
// the normal order lists — most are just abandoned checkouts that never
// attempted payment. This endpoint is the admin-only visibility into the
// ones still outstanding, so a stuck attempt (e.g. a webhook outage meant
// neither verify-payment nor the webhook ever promoted it) isn't completely
// unrecoverable. See /api/admin/checkout-intents/[id]/resolve for the
// recovery action.
export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;

  const env = await getWorkerEnv();
  const ordersKV = getKV(env, "ORDERS_KV");
  if (!ordersKV) {
    return Response.json({ error: "Order storage is not configured." }, { status: 503 });
  }

  try {
    const intents = await listCheckoutIntents(ordersKV);
    intents.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return Response.json({ intents }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not list checkout intents.", error);
    return Response.json({ error: "Could not load checkout attempts." }, { status: 500 });
  }
}
