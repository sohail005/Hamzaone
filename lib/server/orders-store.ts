import { isRecord, withKVLock, type KVStore } from "./kv";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/orderStatus";

export { ORDER_STATUSES };

export type StoredOrderItem = {
  productSlug: string;
  name: string;
  color: string;
  size: string;
  qty: number;
  unitPrice: number;
  engraving?: string;
};

export type StoredOrder = {
  id: string;
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  customer: { name: string; email: string; phone: string };
  address: {
    name: string;
    pin: string;
    line1: string;
    line2?: string;
    landmark?: string;
    city: string;
    state: string;
    type: "Home" | "Work";
  };
  items: StoredOrderItem[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  shipping: number;
  total: number;
  currency: "INR";
  paymentStatus: "pending" | "paid" | "failed" | "refunded";
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
  trackingNumber?: string;
  carrier?: string;
};

export type TrackableOrder = {
  id: string;
  items: Array<{ name: string; qty: number }>;
  total: number;
  currency: "INR";
  paymentStatus: StoredOrder["paymentStatus"];
  status: StoredOrder["status"];
  createdAt: string;
  updatedAt: string;
  trackingNumber?: string;
  carrier?: string;
};

function isStoredOrderItem(value: unknown): value is StoredOrderItem {
  return (
    isRecord(value) &&
    typeof value.productSlug === "string" &&
    typeof value.name === "string" &&
    typeof value.color === "string" &&
    typeof value.size === "string" &&
    typeof value.qty === "number" &&
    typeof value.unitPrice === "number" &&
    (value.engraving === undefined || typeof value.engraving === "string")
  );
}

export function isStoredOrder(value: unknown): value is StoredOrder {
  if (!isRecord(value) || !isRecord(value.customer) || !isRecord(value.address)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.razorpayOrderId === "string" &&
    (value.razorpayPaymentId === undefined || typeof value.razorpayPaymentId === "string") &&
    typeof value.customer.name === "string" &&
    typeof value.customer.email === "string" &&
    typeof value.customer.phone === "string" &&
    typeof value.address.name === "string" &&
    typeof value.address.pin === "string" &&
    typeof value.address.line1 === "string" &&
    (value.address.line2 === undefined || typeof value.address.line2 === "string") &&
    (value.address.landmark === undefined || typeof value.address.landmark === "string") &&
    typeof value.address.city === "string" &&
    typeof value.address.state === "string" &&
    (value.address.type === "Home" || value.address.type === "Work") &&
    Array.isArray(value.items) &&
    value.items.every(isStoredOrderItem) &&
    typeof value.subtotal === "number" &&
    typeof value.discount === "number" &&
    (value.couponCode === undefined || typeof value.couponCode === "string") &&
    typeof value.shipping === "number" &&
    typeof value.total === "number" &&
    value.currency === "INR" &&
    (value.paymentStatus === "pending" ||
      value.paymentStatus === "paid" ||
      value.paymentStatus === "failed" ||
      value.paymentStatus === "refunded") &&
    typeof value.status === "string" &&
    (ORDER_STATUSES as readonly string[]).includes(value.status) &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string" &&
    (value.paidAt === undefined || typeof value.paidAt === "string") &&
    (value.trackingNumber === undefined || typeof value.trackingNumber === "string") &&
    (value.carrier === undefined || typeof value.carrier === "string")
  );
}

function orderKey(id: string) {
  return `order:${id}`;
}

function razorpayOrderKey(razorpayOrderId: string) {
  return `razorpay-order:${razorpayOrderId}`;
}

// Legacy flat index: a single unbounded array of every order id ever created.
// New orders no longer grow this key — they're appended to a per-month bucket
// instead — but it's kept around (read-only) so orders written before this
// change remain discoverable without a migration script.
function legacyOrderIndexKey() {
  return "orders:index";
}

function monthBucketKey(month: string) {
  return `orders:index:month:${month}`;
}

function monthsIndexKey() {
  return "orders:index:months";
}

function monthOf(order: StoredOrder) {
  return order.createdAt.slice(0, 7);
}

async function allOrderIds(kv: KVStore): Promise<string[]> {
  const months = await kv.get(monthsIndexKey(), { type: "json" });
  const monthList = Array.isArray(months) ? (months as string[]) : [];
  const buckets = await Promise.all(monthList.map((month) => kv.get(monthBucketKey(month), { type: "json" })));
  const bucketedIds = buckets.flatMap((bucket) => (Array.isArray(bucket) ? (bucket as string[]) : []));

  const legacy = await kv.get(legacyOrderIndexKey(), { type: "json" });
  const legacyIds = Array.isArray(legacy) ? (legacy as string[]) : [];

  return Array.from(new Set([...bucketedIds, ...legacyIds]));
}

export async function readStoredOrder(kv: KVStore, id: string) {
  const value = await kv.get(orderKey(id), { type: "json" });
  return isStoredOrder(value) ? value : null;
}

export async function readOrderByRazorpayId(kv: KVStore, razorpayOrderId: string) {
  const value = await kv.get(razorpayOrderKey(razorpayOrderId), { type: "json" });
  return typeof value === "string" ? readStoredOrder(kv, value) : null;
}

export async function createStoredOrder(kv: KVStore, order: StoredOrder) {
  await kv.put(orderKey(order.id), JSON.stringify(order));
  await kv.put(razorpayOrderKey(order.razorpayOrderId), JSON.stringify(order.id));

  const month = monthOf(order);
  const bucket = await kv.get(monthBucketKey(month), { type: "json" });
  const bucketIds = Array.isArray(bucket) ? (bucket as string[]) : [];
  await kv.put(monthBucketKey(month), JSON.stringify([...bucketIds, order.id]));

  const months = await kv.get(monthsIndexKey(), { type: "json" });
  const monthList = Array.isArray(months) ? (months as string[]) : [];
  if (!monthList.includes(month)) {
    await kv.put(monthsIndexKey(), JSON.stringify([month, ...monthList]));
  }
}

export async function updateStoredOrder(kv: KVStore, order: StoredOrder) {
  await kv.put(orderKey(order.id), JSON.stringify(order));
}

// A "checkout intent" holds everything needed to build a real order (items,
// pricing, customer, address, the Razorpay order id) from the moment the
// customer clicks "Continue to Razorpay" — but it is NOT a StoredOrder yet:
// it lives under its own keys, outside the month-bucket index, so it never
// shows up in listStoredOrders/the admin or customer order lists. Most
// checkout attempts are abandoned before any payment is actually attempted
// (closed tab, changed mind, retried after a card decline), and those should
// leave no order behind at all. Only once Razorpay reports a real outcome
// (captured, authorized, or failed — see resolveStoredOrderForPayment) does
// the intent get promoted into an actual StoredOrder via createStoredOrder.
// TTL is 7 days — generous enough to survive a delayed settlement or a
// webhook outage without silently losing the only record of a payment that
// Razorpay did actually capture (see checkoutIntentsIndexKey below: if
// neither verify-payment nor the webhook ever reaches us, this index is what
// lets an admin find and manually resolve the attempt before it expires,
// instead of the money being collected with literally no record anywhere).
const CHECKOUT_INTENT_TTL_SECONDS = 60 * 60 * 24 * 7;

function checkoutIntentKey(id: string) {
  return `checkout-intent:${id}`;
}

function checkoutIntentByRazorpayKey(razorpayOrderId: string) {
  return `checkout-intent-razorpay:${razorpayOrderId}`;
}

// Flat list of currently-outstanding intent ids — an admin-visibility index,
// separate from the real order index, so unresolved checkout attempts stay
// out of the normal order lists but aren't completely invisible either. Ids
// are added on create and removed the moment an intent is promoted/deleted;
// entries can still go stale via the KV TTL expiring before cleanup runs, so
// listCheckoutIntents filters out ones that no longer resolve to anything.
function checkoutIntentsIndexKey() {
  return "checkout-intents:index";
}

async function addToCheckoutIntentsIndex(kv: KVStore, id: string) {
  const existing = await kv.get(checkoutIntentsIndexKey(), { type: "json" });
  const ids = Array.isArray(existing) ? (existing as string[]) : [];
  if (!ids.includes(id)) {
    await kv.put(checkoutIntentsIndexKey(), JSON.stringify([id, ...ids]), { expirationTtl: CHECKOUT_INTENT_TTL_SECONDS });
  }
}

async function removeFromCheckoutIntentsIndex(kv: KVStore, id: string) {
  const existing = await kv.get(checkoutIntentsIndexKey(), { type: "json" });
  const ids = Array.isArray(existing) ? (existing as string[]) : [];
  if (ids.includes(id)) {
    await kv.put(checkoutIntentsIndexKey(), JSON.stringify(ids.filter((existingId) => existingId !== id)), {
      expirationTtl: CHECKOUT_INTENT_TTL_SECONDS,
    });
  }
}

export async function createCheckoutIntent(kv: KVStore, intent: StoredOrder) {
  await kv.put(checkoutIntentKey(intent.id), JSON.stringify(intent), { expirationTtl: CHECKOUT_INTENT_TTL_SECONDS });
  await kv.put(checkoutIntentByRazorpayKey(intent.razorpayOrderId), JSON.stringify(intent.id), {
    expirationTtl: CHECKOUT_INTENT_TTL_SECONDS,
  });
  await addToCheckoutIntentsIndex(kv, intent.id);
}

export async function readCheckoutIntent(kv: KVStore, id: string): Promise<StoredOrder | null> {
  const value = await kv.get(checkoutIntentKey(id), { type: "json" });
  return isStoredOrder(value) ? value : null;
}

async function readCheckoutIntentByRazorpayId(kv: KVStore, razorpayOrderId: string): Promise<StoredOrder | null> {
  const value = await kv.get(checkoutIntentByRazorpayKey(razorpayOrderId), { type: "json" });
  return typeof value === "string" ? readCheckoutIntent(kv, value) : null;
}

export async function deleteCheckoutIntent(kv: KVStore, intent: StoredOrder) {
  await kv.delete(checkoutIntentKey(intent.id));
  await kv.delete(checkoutIntentByRazorpayKey(intent.razorpayOrderId));
  await removeFromCheckoutIntentsIndex(kv, intent.id);
}

// Admin-only visibility into checkout attempts that haven't resolved one way
// or the other yet (still genuinely in progress, or stuck because a webhook
// never arrived) — see app/admin/checkout-intents/page.tsx.
export async function listCheckoutIntents(kv: KVStore): Promise<StoredOrder[]> {
  const value = await kv.get(checkoutIntentsIndexKey(), { type: "json" });
  const ids = Array.isArray(value) ? (value as string[]) : [];
  const intents = await Promise.all(ids.map((id) => readCheckoutIntent(kv, id)));
  return intents.filter((intent): intent is StoredOrder => !!intent);
}

// Called from verify-payment and the webhook — both only ever learn about a
// razorpayOrderId, and both can race each other to be the first to observe a
// real outcome for the same order (see fulfillPaidOrder's own lock for the
// same race on the fulfillment side). Locked per razorpayOrderId so only one
// caller ever promotes a given intent into a real, indexed StoredOrder; the
// other waits and then sees the now-real order via readOrderByRazorpayId.
export async function resolveStoredOrderForPayment(kv: KVStore, razorpayOrderId: string): Promise<StoredOrder | null> {
  return withKVLock(
    kv,
    `materialize-lock:${razorpayOrderId}`,
    async () => {
      const existing = await readOrderByRazorpayId(kv, razorpayOrderId);
      if (existing) return existing;

      const intent = await readCheckoutIntentByRazorpayId(kv, razorpayOrderId);
      if (!intent) return null;

      await createStoredOrder(kv, intent);
      await deleteCheckoutIntent(kv, intent);
      return intent;
    },
    { ttlSeconds: 20, maxWaitMs: 15000, pollMs: 200 },
  );
}

export async function listStoredOrders(kv: KVStore, filter?: { status?: string; paymentStatus?: string }) {
  const ids = await allOrderIds(kv);
  const values = await Promise.all(ids.map((id) => readStoredOrder(kv, id)));
  let result = values.filter((v): v is StoredOrder => !!v);
  if (filter?.status) result = result.filter((o) => o.status === filter.status);
  if (filter?.paymentStatus) result = result.filter((o) => o.paymentStatus === filter.paymentStatus);
  return result;
}

export function toTrackableOrder(order: StoredOrder): TrackableOrder {
  return {
    id: order.id,
    items: order.items.map((item) => ({ name: item.name, qty: item.qty })),
    total: order.total,
    currency: order.currency,
    paymentStatus: order.paymentStatus,
    status: order.status,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    trackingNumber: order.trackingNumber,
    carrier: order.carrier,
  };
}
