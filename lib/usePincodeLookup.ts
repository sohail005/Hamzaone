"use client";

import { useCallback, useRef, useState } from "react";

export type PincodeLookupResult = { city: string; state: string };

type Status = "idle" | "loading" | "success" | "error";

export function usePincodeLookup() {
  const [status, setStatus] = useState<Status>("idle");
  const [result, setResult] = useState<PincodeLookupResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const lookup = useCallback(async (pincode: string) => {
    const id = ++requestId.current;
    setStatus("loading");
    setError(null);
    try {
      const res = await fetch(`/api/pincode-lookup?${new URLSearchParams({ pincode })}`);
      const data = await res.json();
      if (id !== requestId.current) return; // a newer lookup superseded this one
      if (!res.ok) {
        setStatus("error");
        setError(data.error ?? "Couldn't look up this PIN code.");
        setResult(null);
        return;
      }
      setResult(data as PincodeLookupResult);
      setStatus("success");
    } catch {
      if (id !== requestId.current) return;
      setStatus("error");
      setError("Couldn't look up this PIN code.");
      setResult(null);
    }
  }, []);

  const reset = useCallback(() => {
    requestId.current++;
    setStatus("idle");
    setResult(null);
    setError(null);
  }, []);

  return { lookup, reset, status, result, error };
}
