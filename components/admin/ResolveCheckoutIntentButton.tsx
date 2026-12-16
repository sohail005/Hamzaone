"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/Button";

const RESOLVE_MESSAGES: Record<string, string> = {
  paid: "Payment found and confirmed — a real order has been created.",
  failed: "Razorpay confirms this payment failed. Marked as failed.",
  still_pending: "Razorpay has authorized but not yet captured this payment.",
  no_payment_found: "No payment found at Razorpay yet for this attempt.",
};

export function ResolveCheckoutIntentButton({ id, onResolved }: { id: string; onResolved?: (outcome: string) => void }) {
  const [resolving, setResolving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function resolve() {
    setResolving(true);
    setError(null);
    setMessage(null);
    try {
      const { resolved } = await api.checkoutIntents.resolve(id);
      setMessage(RESOLVE_MESSAGES[resolved] ?? "Checked Razorpay for this attempt.");
      if (resolved === "paid" || resolved === "failed") onResolved?.(resolved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resolve this checkout attempt.");
    } finally {
      setResolving(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <Button type="button" variant="outline" onClick={resolve} disabled={resolving}>
        {resolving ? "Checking Razorpay…" : "Check Razorpay"}
      </Button>
      {message && <p className="text-xs text-text-muted">{message}</p>}
      {error && <p className="text-xs text-error-text">{error}</p>}
    </div>
  );
}
