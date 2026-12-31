export interface KVStore {
  get(key: string, options: { type: "json" }): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Cloudflare KV has no compare-and-swap, so every "read, compute, write back"
// spot is a lost-update race between concurrent requests (two orders paying
// for the last unit of stock, two webhook deliveries for the same order,
// etc). This lock key narrows that window from "the whole read-modify-write
// cycle, including any external API calls in between" down to a single
// get+put pair, by serializing callers that share a lock key: whoever's `get`
// sees no lock first proceeds, everyone else polls until it clears. It is
// still not a true mutex (KV is only read-after-write consistent within the
// same colo, and two `get`s can in principle land before either `put` does),
// so treat it as "closes the race in practice," not "impossible even in a
// worst-case global propagation race."
export async function withKVLock<T>(
  kv: KVStore,
  lockKey: string,
  fn: () => Promise<T>,
  options?: { ttlSeconds?: number; maxWaitMs?: number; pollMs?: number },
): Promise<T> {
  // Cloudflare KV rejects expirationTtl below 60s, so the lock itself can
  // never expire faster than that — this only matters if a holder crashes
  // without reaching the `finally` below; the normal path deletes the lock
  // immediately on completion, so a 60s floor doesn't slow anything down.
  const ttlSeconds = Math.max(60, options?.ttlSeconds ?? 60);
  const maxWaitMs = options?.maxWaitMs ?? 10000;
  const pollMs = options?.pollMs ?? 150;
  const deadline = Date.now() + maxWaitMs;

  for (;;) {
    const existing = await kv.get(lockKey, { type: "json" });
    if (!existing) {
      await kv.put(lockKey, JSON.stringify({ lockedAt: new Date().toISOString() }), { expirationTtl: ttlSeconds });
      try {
        return await fn();
      } finally {
        await kv.delete(lockKey);
      }
    }
    if (Date.now() >= deadline) {
      throw new Error(`Timed out waiting for a lock held by another request: ${lockKey}`);
    }
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
}

function isKVStore(value: unknown): value is KVStore {
  return (
    isRecord(value) &&
    typeof value.get === "function" &&
    typeof value.put === "function" &&
    typeof value.delete === "function"
  );
}

export interface R2Object {
  body: ReadableStream;
  httpMetadata?: { contentType?: string };
}

export interface R2Bucket {
  put(key: string, value: ReadableStream | ArrayBuffer | Blob, options?: {
    httpMetadata?: { contentType?: string; contentEncoding?: string };
    customMetadata?: Record<string, string>;
  }): Promise<unknown>;
  get(key: string): Promise<R2Object | null>;
  delete(key: string): Promise<void>;
}

function isR2Bucket(value: unknown): value is R2Bucket {
  return isRecord(value) && typeof value.put === "function" && typeof value.get === "function";
}

export interface CloudflareEnv {
  AUTH_KV?: unknown;
  ORDERS_KV?: unknown;
  DATA_KV?: unknown;
  CUSTOM_CREATIONS_FILES?: unknown;
  CUSTOM_CREATIONS_DB?: unknown;
  ALLOWED_ORIGINS?: unknown;
  RAZORPAY_KEY_ID?: unknown;
  RAZORPAY_KEY_SECRET?: unknown;
  RAZORPAY_WEBHOOK_SECRET?: unknown;
  SKYFLEET_API_KEY?: unknown;
  SKYFLEET_PICKUP_PINCODE?: unknown;
  SKYFLEET_PICKUP_NAME?: unknown;
  SKYFLEET_PICKUP_PHONE?: unknown;
  SKYFLEET_PICKUP_ADDRESS?: unknown;
  SKYFLEET_PICKUP_CITY?: unknown;
  SKYFLEET_PICKUP_STATE?: unknown;
  GOOGLE_CLIENT_ID?: unknown;
  GOOGLE_CLIENT_SECRET?: unknown;
  ADMIN_EMAILS?: unknown;
  RESEND_API_KEY?: unknown;
  RESEND_FROM_EMAIL?: unknown;
  R2_ACCOUNT_ID?: unknown;
  R2_ACCESS_KEY_ID?: unknown;
  R2_SECRET_ACCESS_KEY?: unknown;
}

export async function getWorkerEnv(): Promise<CloudflareEnv> {
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  const { env } = await getCloudflareContext({ async: true });
  return env as CloudflareEnv;
}

export function getKV(env: CloudflareEnv, binding: "AUTH_KV" | "ORDERS_KV" | "DATA_KV"): KVStore | null {
  const store = env[binding];
  return isKVStore(store) ? store : null;
}

export function getR2(env: CloudflareEnv, binding: "CUSTOM_CREATIONS_FILES"): R2Bucket | null {
  const bucket = env[binding];
  return isR2Bucket(bucket) ? bucket : null;
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}
