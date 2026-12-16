import { getKV, getWorkerEnv } from "@/lib/server/kv";
import { jsonError } from "@/lib/server/payments";
import { readStoredOrder, updateStoredOrder } from "@/lib/server/orders-store";
import { createSkyfleetShipment } from "@/lib/server/order-fulfillment";
import { SkyfleetApiError, SkyfleetNotConfiguredError, type SkyfleetEnvironment } from "@/lib/skyfleet";
import { requireAdmin } from "@/lib/server/require-admin";

// Lets an admin book the courier shipment for a paid order from inside the
// app instead of the Skyfleet dashboard directly — the automatic booking in
// order-fulfillment.ts only ever runs once, at payment confirmation, so an
// order left without tracking info (Skyfleet misconfigured, wallet empty,
// route not serviceable at that moment, etc.) had no way to pick it back up
// short of booking externally and copy-pasting the AWB in by hand, which
// skips this app's order record entirely and is what left those fields empty.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;

  const { id } = await params;
  const env = await getWorkerEnv();
  const ordersKV = getKV(env, "ORDERS_KV");
  if (!ordersKV) return jsonError("Order storage is not configured. Bind the ORDERS_KV namespace.", 503);

  const order = await readStoredOrder(ordersKV, id);
  if (!order) return jsonError("Order not found.", 404);
  if (order.paymentStatus !== "paid") return jsonError("This order has not been paid yet.", 409);
  if (order.trackingNumber) return jsonError("This order already has a tracking number.", 409);

  // KV has no compare-and-swap, so two near-simultaneous clicks (a fast
  // double-click, or two admins/tabs on the same order) could both pass the
  // trackingNumber check above and each book a real shipment with Skyfleet.
  // This lock key is the closest approximation KV allows: whichever request
  // writes it first wins, and it self-expires so a crashed/slow request can't
  // strand the order unbookable forever.
  const lockKey = `shipment-lock:${id}`;
  const existingLock = await ordersKV.get(lockKey, { type: "json" });
  if (existingLock) return jsonError("A shipment booking for this order is already in progress.", 409);
  await ordersKV.put(lockKey, JSON.stringify({ lockedAt: new Date().toISOString() }), { expirationTtl: 60 });

  const dataKV = getKV(env, "DATA_KV");

  try {
    // Re-read right before the real work: the lock above closes the gap
    // between two requests racing in, but not the gap between this request
    // starting and an earlier one (e.g. the original payment-confirmation
    // booking) finishing in between.
    const fresh = await readStoredOrder(ordersKV, id);
    if (fresh?.trackingNumber) return jsonError("This order already has a tracking number.", 409);

    const shipment = await createSkyfleetShipment(env as SkyfleetEnvironment, dataKV, fresh ?? order);
    const updated = {
      ...(fresh ?? order),
      status: (fresh ?? order).status === "confirmed" ? ("processing" as const) : (fresh ?? order).status,
      trackingNumber: shipment.awbNumber,
      carrier: shipment.courierName,
      updatedAt: new Date().toISOString(),
    };
    await updateStoredOrder(ordersKV, updated);
    return Response.json({ order: updated });
  } catch (error) {
    if (error instanceof SkyfleetNotConfiguredError) {
      return jsonError("Skyfleet credentials are not configured on the server.", 503);
    }
    if (error instanceof SkyfleetApiError) {
      return jsonError(error.message, 502);
    }
    console.error("Could not book a Skyfleet shipment for order.", id, error);
    return jsonError("Could not book the shipment. Please try again.", 500);
  } finally {
    await ordersKV.delete(lockKey);
  }
}
