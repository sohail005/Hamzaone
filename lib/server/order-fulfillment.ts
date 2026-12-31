import { withKVLock, type CloudflareEnv, type KVStore } from "@/lib/server/kv";
import type { EmailEnv } from "@/lib/server/email";
import { readStoredOrder, updateStoredOrder, type StoredOrder } from "@/lib/server/orders-store";
import { incrementCouponUsage, recordOrderInventoryUsage } from "@/lib/server/admin-store";
import { sendOrderConfirmedEmail, notifyAdminNewOrder } from "@/lib/server/email-templates/orders";
import { decrementStock, getProductBySlug } from "@/lib/server/products-store";
import { cartChargeableWeightKg, cartPackageDimensionsCm, type ShippableLine } from "@/lib/shipping";
import { createShipment, SkyfleetNotConfiguredError, type SkyfleetEnvironment } from "@/lib/skyfleet";

// Resolves each line's packed weight from the product catalog (falling back
// to the DEFAULT_ITEM_WEIGHT_KG lib/shipping.ts already uses when a product
// has no recorded weight, e.g. a custom-creation order with no catalog slug)
// and books a courier AWB for the whole order via Skyfleet.
export async function createSkyfleetShipment(env: SkyfleetEnvironment, dataKV: KVStore | null, order: StoredOrder) {
  const shippableLines: ShippableLine[] = await Promise.all(
    order.items.map(async (item) => {
      const product = dataKV ? await getProductBySlug(dataKV, item.productSlug) : null;
      return {
        qty: item.qty,
        weightKg: product?.weightKg,
        lengthCm: product?.lengthCm,
        breadthCm: product?.breadthCm,
        heightCm: product?.heightCm,
      };
    }),
  );
  const packageWeightGrams = cartChargeableWeightKg(shippableLines) * 1000;
  const { lengthCm, widthCm, heightCm } = cartPackageDimensionsCm(shippableLines);

  return createShipment(
    {
      orderNumber: order.id.slice(-20),
      orderAmount: order.total,
      packageWeightGrams,
      packageLengthCm: lengthCm,
      packageWidthCm: widthCm,
      packageHeightCm: heightCm,
      consignee: {
        name: order.address.name,
        address: order.address.line1,
        address2: [order.address.line2, order.address.landmark].filter(Boolean).join(", ") || undefined,
        city: order.address.city,
        state: order.address.state,
        pincode: order.address.pin,
        phone: order.customer.phone,
      },
      items: order.items.map((item) => ({ name: item.name, qty: item.qty, price: item.unitPrice, sku: item.productSlug })),
    },
    env,
  );
}

// Shared "payment just got confirmed" side effects for a normal product order
// (verify-payment, the webhook, and the admin recheck-payment endpoint all
// transition an order into paid/confirmed exactly once and must apply the
// same side effects — coupon usage, inventory, notifications).
export async function fulfillPaidOrder(
  env: CloudflareEnv & EmailEnv,
  ordersKV: KVStore,
  dataKV: KVStore | null,
  order: StoredOrder,
  paymentId: string,
): Promise<StoredOrder> {
  // verify-payment, the webhook, and the admin recheck-payment endpoint can
  // all race to call this for the same order (e.g. Razorpay's webhook firing
  // while the client's verify-payment call is still in flight). A plain
  // read-then-write check isn't enough — two callers can both read
  // "not paid yet" before either writes — so the whole fulfillment body runs
  // under a per-order KV lock: whichever caller gets there first does the
  // real work (stock, coupon, shipment, emails) while everyone else waits;
  // once the lock clears they re-check, see "paid", and just return that
  // result instead of repeating it.
  const alreadyPaid = await readStoredOrder(ordersKV, order.id);
  if (alreadyPaid?.paymentStatus === "paid") {
    return alreadyPaid;
  }

  return withKVLock(
    ordersKV,
    `fulfill-lock:${order.id}`,
    async () => {
      const fresh = await readStoredOrder(ordersKV, order.id);
      if (fresh?.paymentStatus === "paid") {
        return fresh;
      }
      const base = fresh ?? order;

      const now = new Date().toISOString();
      let updated: StoredOrder = {
        ...base,
        razorpayPaymentId: paymentId,
        paymentStatus: "paid",
        status: "confirmed",
        paidAt: now,
        updatedAt: now,
      };
      await updateStoredOrder(ordersKV, updated);

      if (dataKV) {
        await Promise.all([
          base.couponCode
            ? incrementCouponUsage(dataKV, base.couponCode).catch((error) => console.error("Could not increment coupon usage.", error))
            : Promise.resolve(),
          recordOrderInventoryUsage(
            dataKV,
            base.items.map((item) => ({ slug: item.productSlug, color: item.color, size: item.size, qty: item.qty })),
          ).catch((error) => console.error("Could not record inventory usage.", error)),
          ...base.items.map((item) =>
            decrementStock(dataKV, item.productSlug, item.qty).catch((error) => console.error("Could not decrement stock.", error)),
          ),
        ]);
      }

      // A missing/misconfigured Skyfleet account must not block order
      // confirmation — an admin can still book the shipment manually (or fix
      // the config and recheck) via the existing carrier/tracking fields.
      const shipment = await createSkyfleetShipment(env as SkyfleetEnvironment, dataKV, updated).catch((error) => {
        if (!(error instanceof SkyfleetNotConfiguredError)) {
          console.error("Could not create the Skyfleet shipment.", error);
        }
        return null;
      });
      if (shipment) {
        updated = {
          ...updated,
          status: "processing",
          trackingNumber: shipment.awbNumber,
          carrier: shipment.courierName,
          updatedAt: new Date().toISOString(),
        };
        await updateStoredOrder(ordersKV, updated);
      }

      await Promise.all([
        sendOrderConfirmedEmail(env, {
          email: base.customer.email,
          customerName: base.customer.name,
          orderId: base.id,
          items: base.items.map((item) => ({ name: item.name, qty: item.qty })),
          total: base.total,
        }).catch((error) => console.error("Could not send the order confirmation email.", error)),
        notifyAdminNewOrder(env, { orderId: base.id, customerName: base.customer.name, total: base.total }).catch((error) =>
          console.error("Could not notify admins of the new order.", error),
        ),
      ]);

      return updated;
    },
    // Holds the lock for the full fulfillment path (stock/coupon/shipment/
    // emails can take several seconds for a slow Skyfleet call), so the max
    // wait needs enough headroom for that, not just a quick KV op. The TTL
    // floor (60s, Cloudflare KV's minimum) only matters if a holder crashes
    // mid-fulfillment without reaching its `finally`.
    { maxWaitMs: 40000, pollMs: 300 },
  );
}
