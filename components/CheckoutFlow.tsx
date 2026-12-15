"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useCart, cartTotals } from "@/store/cart";
import { useCheckoutForm } from "@/store/checkout-form";
import { api } from "@/lib/api";
import type { Product } from "@/data/products";
import { formatINR, cx } from "@/lib/format";
import { Button } from "./Button";
import { Field, PhoneField } from "./Input";
import { Stepper } from "./Stepper";
import { RazorpayModal } from "./RazorpayModal";
import { useDeliveryEstimate } from "@/lib/useDeliveryEstimate";
import { calculateCheckoutPricing } from "@/lib/checkout-pricing";
import { useShippingRates } from "@/lib/useShippingRates";
import { cartChargeableWeightKg } from "@/lib/shipping";

const STEPS = [
  { key: "contact", label: "Contact" },
  { key: "address", label: "Address" },
  { key: "shipping", label: "Shipping" },
  { key: "review", label: "Review" },
];

export function CheckoutFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const step = params.get("step") ?? "contact";
  const buyNowSlug = params.get("buyNow");
  const canceled = params.get("canceled") === "1";

  const { lines } = useCart();
  const couponCode = useCart((state) => state.couponCode);
  const couponDiscount = useCart((state) => state.couponDiscount);
  const setCoupon = useCart((state) => state.setCoupon);
  const [buyNowProduct, setBuyNowProduct] = useState<Product | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponChecking, setCouponChecking] = useState(false);

  useEffect(() => {
    let active = true;
    if (!buyNowSlug) {
      Promise.resolve().then(() => {
        if (active) setBuyNowProduct(null);
      });
      return () => {
        active = false;
      };
    }
    api.products
      .get(buyNowSlug)
      .then(({ product }) => {
        if (active) setBuyNowProduct(product ?? null);
      })
      .catch(() => {
        if (active) setBuyNowProduct(null);
      });
    return () => {
      active = false;
    };
  }, [buyNowSlug]);

  const effectiveLines = useMemo(() => {
    if (buyNowProduct) {
      return [{
        id: "buynow",
        slug: buyNowProduct.slug,
        name: buyNowProduct.name,
        color: buyNowProduct.colors[0].name,
        size: "Small",
        price: buyNowProduct.price,
        qty: 1,
        availability: buyNowProduct.availability,
        weightKg: buyNowProduct.weightKg,
        lengthCm: buyNowProduct.lengthCm,
        breadthCm: buyNowProduct.breadthCm,
        heightCm: buyNowProduct.heightCm,
      }];
    }
    return lines;
  }, [buyNowProduct, lines]);

  const { subtotal } = cartTotals(effectiveLines);
  const chargeableWeightKg = useMemo(() => cartChargeableWeightKg(effectiveLines), [effectiveLines]);

  // Persisted via useCheckoutForm (localStorage, same pattern as the cart
  // store) so contact/address/shipping-method survive a page refresh — the
  // `step` URL param already survives a reload on its own, so without this
  // the form fields behind it would come back blank while the stepper still
  // shows those steps as done.
  const contact = useCheckoutForm((s) => s.contact);
  const setContact = useCheckoutForm((s) => s.setContact);
  const address = useCheckoutForm((s) => s.address);
  const setAddress = useCheckoutForm((s) => s.setAddress);
  const shippingMethod = useCheckoutForm((s) => s.shippingMethod);
  const setShippingMethod = useCheckoutForm((s) => s.setShippingMethod);

  type SavedAddress = {
    id: string;
    name: string;
    line1: string;
    line2?: string;
    landmark?: string;
    city: string;
    state: string;
    pin: string;
    type: "Home" | "Work";
    isDefault: boolean;
  };
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | "new">("new");
  const [saveToAccount, setSaveToAccount] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  function applySavedAddress(saved: SavedAddress) {
    setAddress({
      pin: saved.pin,
      line1: saved.line1,
      line2: saved.line2 ?? "",
      landmark: saved.landmark ?? "",
      city: saved.city,
      state: saved.state,
      type: saved.type,
    });
    setSelectedAddressId(saved.id);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => {
        if (active) setIsLoggedIn(res.ok);
        return res.ok ? api.addresses.list() : null;
      })
      .then((result: { addresses: SavedAddress[] } | null) => {
        if (!active || !result) return;
        setSavedAddresses(result.addresses);
        const defaultAddress = result.addresses.find((a) => a.isDefault) ?? result.addresses[0];
        // Don't clobber an address already restored from a previous session.
        if (defaultAddress && !useCheckoutForm.getState().address.line1) applySavedAddress(defaultAddress);
      })
      .catch(() => {
        // Guest checkout, or the saved-address lookup failed — keep the blank manual-entry form.
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const delivery = useDeliveryEstimate();
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmingPrice, setConfirmingPrice] = useState(false);

  const activeCouponCode = buyNowProduct ? null : couponCode;
  const activeCouponDiscount = buyNowProduct ? 0 : couponDiscount;
  const realShippingCost = delivery.result?.serviceable
    ? shippingMethod === "express"
      ? delivery.result.expressShippingCost
      : delivery.result.standardShippingCost
    : undefined;
  const { rates: shippingRates, freeShippingThreshold, refresh: refreshShippingRates } = useShippingRates();
  const pricing = useMemo(
    () => calculateCheckoutPricing(subtotal, shippingMethod, activeCouponDiscount, activeCouponCode, realShippingCost, shippingRates, freeShippingThreshold),
    [activeCouponCode, activeCouponDiscount, realShippingCost, shippingMethod, subtotal, shippingRates, freeShippingThreshold],
  );
  const { discount, shipping, total } = pricing;

  useEffect(() => {
    if (!/^\d{6}$/.test(address.pin)) return;
    const timeout = setTimeout(() => delivery.check(address.pin, chargeableWeightKg), 400);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address.pin]);

  function goto(key: string) {
    const sp = new URLSearchParams(params.toString());
    sp.set("step", key);
    sp.delete("canceled");
    router.push(`/checkout?${sp.toString()}`);
  }

  function validateContact() {
    const e: Record<string, string> = {};
    if (!contact.name) e.name = "Name is required.";
    if (!/^\S+@\S+\.\S+$/.test(contact.email)) e.email = "Enter a valid email address.";
    if (!/^\d{10}$/.test(contact.phone)) e.phone = "Enter a valid 10-digit phone number.";
    setErrors(e);
    if (Object.keys(e).length === 0) goto("address");
  }

  function validateAddress() {
    if (selectedAddressId !== "new") {
      setErrors({});
      goto("shipping");
      return;
    }
    const e: Record<string, string> = {};
    if (!/^\d{6}$/.test(address.pin)) e.pin = "Enter a valid 6-digit PIN code.";
    if (!address.line1) e.line1 = "Address line 1 is required.";
    if (!address.city) e.city = "City is required.";
    if (!address.state) e.state = "State is required.";
    setErrors(e);
    if (Object.keys(e).length === 0) {
      if (saveToAccount) {
        api.addresses.create({ ...address, name: contact.name }).catch(() => {
          // Non-blocking — checkout should proceed even if saving the address fails.
        });
      }
      goto("shipping");
    }
  }

  async function applyCoupon(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("coupon") ?? "").trim().toUpperCase();
    if (!code) {
      setCoupon(null, 0);
      setCouponError(null);
      return;
    }
    setCouponChecking(true);
    setCouponError(null);
    try {
      const result = await api.coupons.validate(code, subtotal);
      setCoupon(result.couponCode, result.discount);
    } catch (err) {
      setCoupon(null, 0);
      setCouponError(err instanceof Error ? err.message : "Could not apply this coupon.");
    } finally {
      setCouponChecking(false);
    }
  }

  // Re-fetch shipping settings and re-validate the coupon right before opening
  // the payment modal — both are only fetched once on page load otherwise, so
  // if an admin changes shipping rates/thresholds or the coupon's validity
  // while this tab is open, the displayed total can drift from what the
  // server actually charges at order-creation time. This keeps the "Pay ₹X"
  // button's amount accurate at the moment that matters.
  async function openPaymentModal() {
    setConfirmingPrice(true);
    try {
      await refreshShippingRates();
      if (activeCouponCode) {
        try {
          const result = await api.coupons.validate(activeCouponCode, subtotal);
          setCoupon(result.couponCode, result.discount);
        } catch {
          setCoupon(null, 0);
        }
      }
    } finally {
      setConfirmingPrice(false);
      setModalOpen(true);
    }
  }

  function handleResult(
    result: "success" | "pending",
    payment?: { orderId: string; paymentId: string },
  ) {
    setModalOpen(false);
    if (result === "success" && payment) {
      router.push(`/order/success?order=${encodeURIComponent(payment.orderId)}&paymentId=${encodeURIComponent(payment.paymentId)}`);
      return;
    }
    if (payment) {
      router.push(`/checkout?step=pending&order=${encodeURIComponent(payment.orderId)}&paymentId=${encodeURIComponent(payment.paymentId)}`);
      return;
    }
    goto("pending");
  }

  if (step === "pending") {
    const pendingOrderId = params.get("order");
    return (
      <div className="mx-auto flex max-w-[1280px] flex-col items-center gap-4 px-4 py-24 text-center sm:px-6">
        <h1 className="text-2xl font-bold">Payment pending</h1>
        <p className="max-w-md text-sm text-text-muted">
          Razorpay authorized this test payment, but it has not confirmed capture yet. Don&apos;t retry this payment until you have checked its status.
        </p>
        {pendingOrderId && <p className="text-sm">Order ID: <span className="font-semibold">{pendingOrderId}</span></p>}
        <div className="flex gap-3">
          <Link href={`/track-order${pendingOrderId ? `?order=${encodeURIComponent(pendingOrderId)}` : ""}`}><Button variant="outline">Track this order</Button></Link>
          <Link href="/contact"><Button>Contact the store</Button></Link>
          <Link href="/shop"><Button variant="ghost">Return to shop</Button></Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6">
      <div className="flex items-center justify-between">
        <h1 className="text-[28px] font-bold">Checkout</h1>
        <Link href="/cart" className="text-sm font-semibold text-accent-text">Back to cart</Link>
      </div>

      <div className="mt-6">
        <Stepper steps={STEPS} current={step} onStepClick={goto} />
      </div>

      {canceled && (
        <div className="mt-4 rounded-card bg-warning-tint px-4 py-3 text-sm text-warning-text">
          Payment window closed. You have not been charged — try again when ready.
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-[1fr_340px]">
        <div className="rounded-card bg-surface p-6 shadow-sm">
          {step === "contact" && (
            <div className="flex flex-col gap-4">
              <Field id="name" label="Full name" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} error={errors.name} />
              <Field id="email" label="Email" type="email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} error={errors.email} />
              <PhoneField id="phone" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value.replace(/\D/g, "").slice(-10) })} error={errors.phone} />
              <Button onClick={validateContact} className="self-start">Continue</Button>
            </div>
          )}

          {step === "address" && (
            <div className="flex flex-col gap-4">
              {Object.keys(errors).length > 0 && (
                <div className="rounded-card bg-error-tint px-4 py-3 text-sm text-error-tint-text">Please fix the errors below.</div>
              )}

              {savedAddresses.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-semibold">Choose a delivery address</p>
                  {savedAddresses.map((saved) => (
                    <label key={saved.id} className={`flex items-start gap-3 rounded-card border p-4 ${selectedAddressId === saved.id ? "border-accent" : "border-border"}`}>
                      <input type="radio" name="saved-address" className="mt-1" checked={selectedAddressId === saved.id} onChange={() => applySavedAddress(saved)} />
                      <div className="text-sm">
                        <p className="font-semibold">{saved.name} · <span className="text-xs text-text-muted">{saved.type}</span>{saved.isDefault && <span className="ml-2 rounded-full bg-mto-chip-bg px-2 py-0.5 text-xs font-semibold text-accent-text">Default</span>}</p>
                        <p className="text-text-muted">{saved.line1}, {saved.city}, {saved.state} {saved.pin}</p>
                      </div>
                    </label>
                  ))}
                  <label className={`flex items-center gap-3 rounded-card border p-4 ${selectedAddressId === "new" ? "border-accent" : "border-border"}`}>
                    <input type="radio" name="saved-address" checked={selectedAddressId === "new"} onChange={() => setSelectedAddressId("new")} />
                    <span className="text-sm font-semibold">Use a new address</span>
                  </label>
                </div>
              )}

              {selectedAddressId === "new" && (
                <>
              <div>
                <Field id="pin" label="PIN code" value={address.pin} maxLength={6} onChange={(e) => setAddress({ ...address, pin: e.target.value })} error={errors.pin} />
                {delivery.status === "loading" && <p className="mt-1 text-sm text-text-muted">Checking delivery…</p>}
                {delivery.status === "success" && delivery.result && (
                  <p className={cx("mt-1 text-sm", delivery.result.serviceable ? "text-success-text" : "text-error-text")}>
                    {delivery.result.message}
                  </p>
                )}
                {delivery.status === "error" && delivery.error && (
                  <p className="mt-1 text-sm text-text-muted">{delivery.error}</p>
                )}
              </div>
              <Field id="line1" label="Address line 1" value={address.line1} onChange={(e) => setAddress({ ...address, line1: e.target.value })} error={errors.line1} />
              <Field id="line2" label="Address line 2 (optional)" value={address.line2} onChange={(e) => setAddress({ ...address, line2: e.target.value })} />
              <Field id="landmark" label="Landmark (optional)" value={address.landmark} onChange={(e) => setAddress({ ...address, landmark: e.target.value })} />
              <div className="grid grid-cols-2 gap-4">
                <Field id="city" label="City" value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} error={errors.city} />
                <Field id="state" label="State" value={address.state} onChange={(e) => setAddress({ ...address, state: e.target.value })} error={errors.state} />
              </div>
              <div className="flex gap-2">
                {(["Home", "Work"] as const).map((t) => (
                  <button key={t} onClick={() => setAddress({ ...address, type: t })} className={`rounded-full px-4 py-2 text-sm font-semibold ${address.type === t ? "bg-mto-chip-bg text-accent-text" : "border border-border-input"}`}>{t}</button>
                ))}
              </div>
              {isLoggedIn && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={saveToAccount} onChange={(e) => setSaveToAccount(e.target.checked)} />
                  Save this address to my account
                </label>
              )}
                </>
              )}

              <div className="flex gap-2">
                <Button variant="outline" onClick={() => goto("contact")}>Back</Button>
                <Button onClick={validateAddress}>Continue</Button>
              </div>
            </div>
          )}

          {step === "shipping" && (
            <div className="flex flex-col gap-4">
              <div className="rounded-card border border-border p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Deliver to</h3>
                  <button onClick={() => goto("address")} className="text-xs font-semibold text-accent-text">Change</button>
                </div>
                <p className="mt-1 text-sm text-text-muted">
                  {contact.name} · {address.line1}{address.line2 ? `, ${address.line2}` : ""}, {address.city}, {address.state} {address.pin}
                </p>
              </div>
              {[
                {
                  key: "standard",
                  label: "Standard shipping",
                  price: calculateCheckoutPricing(subtotal, "standard", activeCouponDiscount, activeCouponCode, delivery.result?.serviceable ? delivery.result.standardShippingCost : undefined, shippingRates, freeShippingThreshold).shipping,
                  eta: "3–6 business days after dispatch (estimate)",
                },
                {
                  key: "express",
                  label: "Express shipping",
                  price: calculateCheckoutPricing(subtotal, "express", activeCouponDiscount, activeCouponCode, delivery.result?.serviceable ? delivery.result.expressShippingCost : undefined, shippingRates, freeShippingThreshold).shipping,
                  eta: "1–3 business days after dispatch (estimate)",
                },
              ].map((opt) => (
                <label key={opt.key} className={`flex items-center justify-between rounded-card border p-4 ${shippingMethod === opt.key ? "border-accent" : "border-border"}`}>
                  <div className="flex items-center gap-3">
                    <input type="radio" name="shipping" checked={shippingMethod === opt.key} onChange={() => setShippingMethod(opt.key as "standard" | "express")} />
                    <div>
                      <p className="text-sm font-semibold">{opt.label}</p>
                      <p className="text-xs text-text-muted">{opt.eta}</p>
                    </div>
                  </div>
                  <span className="text-sm font-semibold">{opt.price === 0 ? "Free" : formatINR(opt.price)}</span>
                </label>
              ))}
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => goto("address")}>Back</Button>
                <Button onClick={() => goto("review")}>Continue</Button>
              </div>
            </div>
          )}

          {step === "review" && (
            <div className="flex flex-col gap-5">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Contact</h3>
                  <button onClick={() => goto("contact")} className="text-xs font-semibold text-accent-text">Edit</button>
                </div>
                <p className="text-sm text-text-muted">{contact.name || "Guest"} · {contact.email} · {contact.phone}</p>
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Shipping address</h3>
                  <button onClick={() => goto("address")} className="text-xs font-semibold text-accent-text">Edit</button>
                </div>
                <p className="text-sm text-text-muted">{contact.name}, {address.line1}, {address.city}, {address.state} {address.pin}</p>
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Shipping method</h3>
                  <button onClick={() => goto("shipping")} className="text-xs font-semibold text-accent-text">Edit</button>
                </div>
                <p className="text-sm text-text-muted">{shippingMethod === "express" ? "Express" : "Standard"} — {shipping === 0 ? "Free" : formatINR(shipping)}</p>
              </div>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-0.5" />
                I agree to the <Link href="/terms" className="underline">terms and conditions</Link>.
              </label>
              <Button disabled={!terms || confirmingPrice} loading={confirmingPrice} size="lg" onClick={openPaymentModal}>
                {confirmingPrice ? "Confirming price…" : `Pay ${formatINR(total)} securely`}
              </Button>
            </div>
          )}
        </div>

        <div className="rounded-card bg-surface p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold">Order summary</h3>
          <ul className="flex flex-col gap-2 text-sm">
            {effectiveLines.map((l) => (
              <li key={l.id} className="flex justify-between">
                <span className="text-text-muted">{l.name} × {l.qty}</span>
              <span>{formatINR((l.price + (l.engraving ? 99 : 0)) * l.qty)}</span>
              </li>
            ))}
          </ul>
          {buyNowProduct ? (
            <p className="mt-3 text-xs text-text-muted">Coupons aren&apos;t available for Buy Now orders.</p>
          ) : (
            <form onSubmit={applyCoupon} className="mt-3 border-t border-border pt-3">
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <Field id="coupon" name="coupon" key={couponCode ?? "none"} defaultValue={couponCode ?? ""} placeholder="Coupon code" error={couponError ?? undefined} />
                </div>
                <Button type="submit" variant="outline" className="shrink-0" disabled={couponChecking}>{couponChecking ? "Checking…" : "Apply"}</Button>
              </div>
              {couponCode && discount > 0 && <p className="mt-2 text-sm text-success-text">Coupon {couponCode} applied — {formatINR(discount)} off.</p>}
            </form>
          )}
          <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3 text-sm">
            <div className="flex justify-between"><span className="text-text-muted">Subtotal</span><span>{formatINR(subtotal)}</span></div>
            {discount > 0 && <div className="flex justify-between text-success-text"><span>Coupon {activeCouponCode}</span><span>−{formatINR(discount)}</span></div>}
            <div className="flex justify-between"><span className="text-text-muted">Shipping</span><span>{shipping === 0 ? "Free" : formatINR(shipping)}</span></div>
            <div className="flex justify-between text-base font-bold"><span>Total</span><span>{formatINR(total)}</span></div>
          </div>
        </div>
      </div>

      {modalOpen && (
        <RazorpayModal
          amount={total}
          items={effectiveLines.map((line) => ({
            productSlug: line.slug,
            qty: line.qty,
            color: line.color,
            size: line.size,
            ...(line.engraving ? { engraving: line.engraving } : {}),
          }))}
          shippingMethod={shippingMethod}
          couponCode={pricing.couponCode}
          customer={contact}
          address={{ ...address, name: contact.name }}
          onResult={handleResult}
          onClose={() => {
            setModalOpen(false);
            router.push("/checkout?step=review&canceled=1");
          }}
        />
      )}
    </div>
  );
}
