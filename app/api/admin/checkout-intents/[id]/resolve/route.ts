import { getKV, getWorkerEnv } from "@/lib/server/kv";
import { getRazorpayCredentials, jsonError, readJson } from "@/lib/server/payments";
import { readCheckoutIntent, resolveStoredOrderForPayment, updateStoredOrder } from "@/lib/server/orders-store";
import { fulfillPaidOrder } from "@/lib/server/order-fulfillment";
import { requireAdmin } from "@/lib/server/require-admin";

type RazorpayPayment = { id: string; status: string; amount: number; currency: string; order_id: string };

function isRazorpayPayment(value: unknown): value is RazorpayPayment {
  if (typeof value !== "object" || value === null) return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.id === "string" &&
    typeof p.status === "string" &&
    typeof p.amount === "number" &&
    typeof p.currency === "string" &&
    typeof p.order_id === "string"
  );
}

// The admin-triggered counterpart to verify-payment/the webhook: for a
// checkout intent that never resolved on its own (customer's tab closed
// right after paying, before verify-payment ran, and the webhook also never
// arrived or was misconfigured), this asks Razorpay directly whether the
// payment actually went through, and promotes+fulfills the order if so —
// otherwise the payment would be collected with no record of it anywhere in
// this app, recoverable only via a direct KV read or the Razorpay dashboard.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;

  const { id } = await params;
  const env = await getWorkerEnv();
  const ordersKV = getKV(env, "ORDERS_KV");
  if (!ordersKV) return jsonError("Order storage is not configured. Bind the ORDERS_KV namespace.", 503);

  const credentials = getRazorpayCredentials(env);
  if (!credentials.ok) return jsonError(credentials.error, 503);

  try {
    const intent = await readCheckoutIntent(ordersKV, id);
    if (!intent) {
      return jsonError("This checkout attempt was already resolved or has expired.", 404);
    }

    let response: Response;
    try {
      response = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(intent.razorpayOrderId)}/payments`, {
        headers: { Authorization: credentials.authorization },
      });
    } catch (error) {
      console.error("Could not reach Razorpay to resolve a checkout intent.", error);
      return jsonError("Could not reach Razorpay. Please try again.", 502);
    }

    const result = await readJson(response);
    if (response.status === 401 || response.status === 403) {
      console.error("Razorpay rejected the configured credentials.", response.status);
      return jsonError("Razorpay credentials were rejected. Check the server configuration.", 401);
    }
    if (!response.ok || !Array.isArray(result?.items)) {
      console.error("Could not fetch Razorpay payments for a checkout intent.", response.status);
      return jsonError("Could not fetch payments for this attempt from Razorpay.", 502);
    }

    const payments = result.items.filter(isRazorpayPayment);
    const expectedAmount = Math.round(intent.total * 100);
    const matches = (p: RazorpayPayment) =>
      p.order_id === intent.razorpayOrderId && p.amount === expectedAmount && p.currency === "INR";

    const captured = payments.find((p) => p.status === "captured" && matches(p));
    if (captured) {
      const order = await resolveStoredOrderForPayment(ordersKV, intent.razorpayOrderId);
      if (!order) return jsonError("Could not materialize this order. Please try again.", 500);
      const updated = await fulfillPaidOrder(env, ordersKV, getKV(env, "DATA_KV"), order, captured.id);
      return Response.json({ order: updated, resolved: "paid" });
    }

    const authorized = payments.find((p) => p.status === "authorized" && matches(p));
    if (authorized) {
      const captureResponse = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(authorized.id)}/capture`,
        {
          method: "POST",
          headers: { Authorization: credentials.authorization, "Content-Type": "application/json" },
          body: JSON.stringify({ amount: authorized.amount, currency: "INR" }),
        },
      );
      const capturedPayment = await readJson(captureResponse);
      if (captureResponse.status === 401 || captureResponse.status === 403) {
        console.error("Razorpay rejected the configured credentials during capture.", captureResponse.status);
        return jsonError("Razorpay credentials were rejected. Check the server configuration.", 401);
      }
      if (captureResponse.ok && capturedPayment?.status === "captured" && capturedPayment.id === authorized.id) {
        const order = await resolveStoredOrderForPayment(ordersKV, intent.razorpayOrderId);
        if (!order) return jsonError("Could not materialize this order. Please try again.", 500);
        const updated = await fulfillPaidOrder(env, ordersKV, getKV(env, "DATA_KV"), order, authorized.id);
        return Response.json({ order: updated, resolved: "paid" });
      }
      return Response.json({ resolved: "still_pending" });
    }

    const failed = payments.find((p) => p.status === "failed" && p.order_id === intent.razorpayOrderId);
    if (failed) {
      const order = await resolveStoredOrderForPayment(ordersKV, intent.razorpayOrderId);
      if (order && order.paymentStatus === "pending") {
        const updated = {
          ...order,
          razorpayPaymentId: failed.id,
          paymentStatus: "failed" as const,
          updatedAt: new Date().toISOString(),
        };
        await updateStoredOrder(ordersKV, updated);
        return Response.json({ order: updated, resolved: "failed" });
      }
      return Response.json({ order, resolved: "failed" });
    }

    return Response.json({ resolved: "no_payment_found" });
  } catch (error) {
    console.error("Could not resolve checkout intent.", id, error);
    return jsonError("Could not resolve this checkout attempt.", 500);
  }
}
