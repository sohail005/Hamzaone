"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { DEFAULT_FREE_SHIPPING_THRESHOLD, FALLBACK_SHIPPING, type ShippingMethod } from "@/lib/checkout-pricing";

export function useShippingRates(): {
  rates: Record<ShippingMethod, number>;
  freeShippingThreshold: number;
  refresh: () => Promise<void>;
} {
  const [rates, setRates] = useState<Record<ShippingMethod, number>>(FALLBACK_SHIPPING);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(DEFAULT_FREE_SHIPPING_THRESHOLD);

  useEffect(() => {
    let active = true;
    api.storeSettings
      .get()
      .then(({ settings }) => {
        if (!active) return;
        if (settings.standardShipping != null && settings.expressShipping != null) {
          setRates({ standard: settings.standardShipping, express: settings.expressShipping });
        }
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
  // shipping-settings changes made elsewhere since this page first loaded.
  async function refresh() {
    try {
      const { settings } = await api.storeSettings.get();
      if (settings.standardShipping != null && settings.expressShipping != null) {
        setRates({ standard: settings.standardShipping, express: settings.expressShipping });
      }
      if (settings.freeShippingThreshold != null) {
        setFreeShippingThreshold(settings.freeShippingThreshold);
      }
    } catch {
      // Keep whatever rates are already loaded — a failed refresh shouldn't block checkout.
    }
  }

  return { rates, freeShippingThreshold, refresh };
}
