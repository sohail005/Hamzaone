import { withKVLock, type KVStore } from "./kv";

function subsKey(slug: string) {
  return `restock-subs:${slug}`;
}

function lockKey(slug: string) {
  return `restock-lock:${slug}`;
}

export async function addRestockSubscriber(kv: KVStore, slug: string, email: string): Promise<void> {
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
// restock notifies each subscriber exactly once even if stock gets updated
// again (e.g. a second admin edit) before the emails finish sending.
export async function takeRestockSubscribers(kv: KVStore, slug: string): Promise<string[]> {
  return withKVLock(kv, lockKey(slug), async () => {
    const existing = (await kv.get(subsKey(slug), { type: "json" })) as string[] | null;
    const list = Array.isArray(existing) ? existing : [];
    if (list.length > 0) await kv.delete(subsKey(slug));
    return list;
  });
}
