"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ShippingMethod } from "@/lib/checkout-pricing";

export type CheckoutContact = { name: string; email: string; phone: string };

export type CheckoutAddress = {
  pin: string;
  line1: string;
  line2: string;
  landmark: string;
  city: string;
  state: string;
  type: "Home" | "Work";
};

const emptyContact: CheckoutContact = { name: "", email: "", phone: "" };
const emptyAddress: CheckoutAddress = { pin: "", line1: "", line2: "", landmark: "", city: "", state: "", type: "Home" };

type CheckoutFormState = {
  contact: CheckoutContact;
  address: CheckoutAddress;
  shippingMethod: ShippingMethod;
  setContact: (contact: CheckoutContact) => void;
  setAddress: (address: CheckoutAddress) => void;
  setShippingMethod: (shippingMethod: ShippingMethod) => void;
};

export const useCheckoutForm = create<CheckoutFormState>()(
  persist(
    (set) => ({
      contact: emptyContact,
      address: emptyAddress,
      shippingMethod: "standard",
      setContact: (contact) => set({ contact }),
      setAddress: (address) => set({ address }),
      setShippingMethod: (shippingMethod) => set({ shippingMethod }),
    }),
    {
      name: "hamzaone-checkout-form",
      skipHydration: true,
    },
  ),
);
