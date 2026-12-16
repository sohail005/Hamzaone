"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { DEFAULT_FREE_SHIPPING_THRESHOLD, FALLBACK_SHIPPING, type ShippingMethod } from "@/lib/checkout-pricing";

// Shipping cost itself is always a live Skyfleet quote (see CheckoutFlow's
// use of useDeliveryEstimate) — FALLBACK_SHIPPING is a fixed, non-editable
// constant used only when Skyfleet can't quote a route at all. This hook's
// job is just the free-shipping-threshold *promo rule*, which is still an
// admin-configurable business decision, unlike the shipping price itself.
export function useShippingRates(): {
  rates: Record<ShippingMethod, number>;
  freeShippingThreshold: number;
  refresh: () => Promise<void>;
} {
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(DEFAULT_FREE_SHIPPING_THRESHOLD);

  useEffect(() => {
    let active = true;
    api.storeSettings
      .get()
      .then(({ settings }) => {
        if (!active) return;
        if (settings.freeShippingThreshold != null) {
          setFreeShippingThreshold(settings.freeShippingThreshold);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Callable on demand (e.g. right before opening the payment modal) to pick up
  // a free-shipping-threshold change made elsewhere since this page first loaded.
  async function refresh() {
    try {
      const { settings } = await api.storeSettings.get();
      if (settings.freeShippingThreshold != null) {
        setFreeShippingThreshold(settings.freeShippingThreshold);
      }
    } catch {
      // Keep whatever threshold is already loaded — a failed refresh shouldn't block checkout.
    }
  }

  return { rates: FALLBACK_SHIPPING, freeShippingThreshold, refresh };
}
