"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "./Button";

const STORAGE_KEY = "hamzaone-newsletter-subscribed";

function subscribeToStorage(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
}

function getIsHidden() {
  return window.localStorage.getItem(STORAGE_KEY) === "1";
}

export function Newsletter() {
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Reads localStorage as an external store so the "already subscribed" check
  // is SSR-safe (server snapshot is always "not hidden") without an effect.
  const hidden = useSyncExternalStore(subscribeToStorage, getIsHidden, () => false);

  if (hidden) return null;

  return (
    <div className="flex flex-col items-stretch gap-6 rounded-sheet bg-art-tile p-8 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:p-12">
      <div className="flex-1 sm:basis-[320px]">
        <h2 className="text-[32px] font-bold">New drops, first.</h2>
        <p className="mt-2 text-text-muted">One email when a new collection lands. No spam, unsubscribe anytime.</p>
      </div>
      {subscribed ? (
        <p role="status" className="font-semibold text-success-text sm:flex-1 sm:basis-[360px]">
          ✓ You are subscribed. Check your inbox for a welcome email.
        </p>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            setSubmitting(true);
            try {
              const res = await fetch("/api/newsletter", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email }),
              });
              if (!res.ok) {
                const data = await res.json().catch(() => null);
                setError(data?.error ?? "Something went wrong. Try again.");
                return;
              }
              window.localStorage.setItem(STORAGE_KEY, "1");
              setSubscribed(true);
            } catch {
              setError("Something went wrong. Try again.");
            } finally {
              setSubmitting(false);
            }
          }}
          className="flex flex-wrap items-start gap-2 sm:flex-1 sm:basis-[360px]"
        >
          <label htmlFor="nl" className="sr-only">Email address</label>
          <input
            id="nl"
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="h-12 flex-1 rounded-input border border-border-input bg-surface px-3.5 text-base outline-none focus:border-text sm:basis-[220px]"
          />
          <Button type="submit" variant="secondary" disabled={submitting}>
            {submitting ? "Subscribing…" : "Subscribe"}
          </Button>
          {error ? (
            <p role="alert" className="w-full text-sm text-error-text">
              {error}
            </p>
          ) : null}
        </form>
      )}
    </div>
  );
}
