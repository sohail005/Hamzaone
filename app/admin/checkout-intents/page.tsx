"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { ResolveCheckoutIntentButton } from "@/components/admin/ResolveCheckoutIntentButton";

type Intent = {
  id: string;
  razorpayOrderId: string;
  customer: { name: string; email: string; phone: string };
  total: number;
  createdAt: string;
  paymentStatus: string;
};

export default function CheckoutIntentsPage() {
  const [intents, setIntents] = useState<Intent[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.checkoutIntents
      .list()
      .then(({ intents }: { intents: Intent[] }) => setIntents(intents))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load checkout attempts."))
      .finally(() => setLoaded(true));
  }, []);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold">Checkout attempts</h1>
        <p className="mt-1 max-w-2xl text-sm text-text-muted">
          Customers who opened Razorpay checkout but whose payment outcome hasn&apos;t been confirmed yet — most of
          these are simply abandoned (closed the tab, changed their mind) and will quietly expire on their own. If a
          customer says they paid but see no order confirmation, find their attempt here and click &quot;Check
          Razorpay&quot; — this looks up the payment directly with Razorpay and creates the order if it actually went
          through.
        </p>
      </div>

      {!loaded && <p className="text-sm text-text-muted">Loading…</p>}
      {error && <p className="text-sm text-error-text">{error}</p>}
      {loaded && !error && intents.length === 0 && (
        <p className="text-sm text-text-muted">No unresolved checkout attempts right now.</p>
      )}

      {intents.length > 0 && (
        <div className="overflow-x-auto rounded-card bg-surface shadow-sm">
          <table className="w-full min-w-[700px] text-sm">
            <thead className="border-b border-border text-left text-text-muted">
              <tr>
                <th className="px-4 py-3">Attempt</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Started</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {intents.map((intent) => (
                <tr key={intent.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium">{intent.id}</td>
                  <td className="px-4 py-3">
                    <p>{intent.customer.name}</p>
                    <p className="text-xs text-text-muted">{intent.customer.email}</p>
                  </td>
                  <td className="px-4 py-3">{formatINR(intent.total)}</td>
                  <td className="px-4 py-3 text-xs text-text-muted">{intent.createdAt}</td>
                  <td className="px-4 py-3">
                    <ResolveCheckoutIntentButton
                      id={intent.id}
                      onResolved={() => setIntents((current) => current.filter((i) => i.id !== intent.id))}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
