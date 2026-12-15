"use client";

import { useEffect } from "react";
import { useCart } from "@/store/cart";
import { useCheckoutForm } from "@/store/checkout-form";

export function CartHydration() {
  useEffect(() => {
    void useCart.persist.rehydrate();
    void useCheckoutForm.persist.rehydrate();
  }, []);

  return null;
}
