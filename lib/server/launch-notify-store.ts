import { withKVLock, type KVStore } from "./kv";

function subsKey(slug: string) {
  return `launch-subs:${slug}`;
}

function lockKey(slug: string) {
  return `launch-lock:${slug}`;
}

export async function addLaunchSubscriber(kv: KVStore, slug: string, email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  await withKVLock(kv, lockKey(slug), async () => {
    const existing = (await kv.get(subsKey(slug), { type: "json" })) as string[] | null;
    const list = Array.isArray(existing) ? existing : [];
    if (!list.includes(normalized)) {
      await kv.put(subsKey(slug), JSON.stringify([...list, normalized]));
    }
  });
}

// Reads and clears a product's subscriber list in one locked step, so a
// launch notifies each subscriber exactly once even if the product is
// edited again (e.g. a second admin save) before the emails finish sending.
export async function takeLaunchSubscribers(kv: KVStore, slug: string): Promise<string[]> {
  return withKVLock(kv, lockKey(slug), async () => {
    const existing = (await kv.get(subsKey(slug), { type: "json" })) as string[] | null;
    const list = Array.isArray(existing) ? existing : [];
    if (list.length > 0) await kv.delete(subsKey(slug));
    return list;
  });
}
