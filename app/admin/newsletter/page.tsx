import { listNewsletterSubscribers } from "@/lib/server/admin-store";
import { getKV, getWorkerEnv } from "@/lib/server/kv";

export default async function AdminNewsletterPage() {
  const env = await getWorkerEnv();
  const kv = getKV(env, "DATA_KV");
  const subscribers = kv ? await listNewsletterSubscribers(kv) : [];

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold">Newsletter</h1>
      {subscribers.length === 0 ? (
        <p className="text-sm text-text-muted">No subscribers yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-card bg-surface shadow-sm">
          <table className="w-full min-w-[400px] text-sm">
            <thead className="border-b border-border text-left text-text-muted">
              <tr>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Subscribed</th>
              </tr>
            </thead>
            <tbody>
              {subscribers.map((s) => (
                <tr key={s.email} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium">{s.email}</td>
                  <td className="px-4 py-3 text-text-muted">{new Date(s.subscribedAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
