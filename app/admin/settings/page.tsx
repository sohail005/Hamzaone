"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock } from "lucide-react";
import { Field } from "@/components/Input";
import { Button } from "@/components/Button";
import { api } from "@/lib/api";
import { cx } from "@/lib/format";
import { FALLBACK_SHIPPING } from "@/lib/checkout-pricing";
import { isValidColor, parseColor, toHexString } from "@/lib/color";

const SECTIONS = [
  { key: "store", label: "Store details" },
  { key: "branding", label: "Branding" },
  { key: "shipping", label: "Shipping" },
  { key: "payment", label: "Payment", restricted: true },
  { key: "tax", label: "Tax", restricted: true },
  { key: "notifications", label: "Notifications" },
  { key: "account", label: "Admin accounts", restricted: true },
];

type StoreSettings = {
  storeName: string;
  supportEmail: string;
  accentColor: string;
  freeShippingThreshold: string;
};

type AdminSummary = { id: string; name: string; email: string; createdAt: string };

const EMPTY_SETTINGS: StoreSettings = { storeName: "", supportEmail: "", accentColor: "", freeShippingThreshold: "" };
const EMPTY_NEW_ADMIN = { name: "", email: "", password: "" };

// `Number("")` is 0, not NaN — without this, leaving a shipping field blank
// and saving silently zeroed it out instead of leaving the existing value
// alone. A free-shipping threshold of 0 means "every order ships free"
// (subtotal >= 0 is always true), which is how an unset threshold field
// quietly made all standard-shipping orders free sitewide.
function parseOptionalNumber(value: string): number | undefined {
  const trimmed = value.trim();
  if (trimmed === "") return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : undefined;
}
const ACCENT_HINT = "6-digit hex (#2563EB) or rgba (rgba(37, 99, 235, 1))";

function SettingsContent() {
  const router = useRouter();
  const params = useSearchParams();
  const section = params.get("section") ?? "store";
  const [role, setRole] = useState<"Owner" | "Staff">("Owner");

  const [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState<StoreSettings>(EMPTY_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [admins, setAdmins] = useState<AdminSummary[]>([]);
  const [adminsLoaded, setAdminsLoaded] = useState(false);
  const [newAdmin, setNewAdmin] = useState(EMPTY_NEW_ADMIN);
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminCreated, setAdminCreated] = useState(false);

  useEffect(() => {
    api.storeSettings
      .get()
      .then(({ settings }) => {
        setForm({
          storeName: settings.storeName ?? "",
          supportEmail: settings.supportEmail ?? "",
          accentColor: settings.accentColor ?? "",
          freeShippingThreshold: settings.freeShippingThreshold != null ? String(settings.freeShippingThreshold) : "",
        });
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load settings."))
      .finally(() => setLoaded(true));
  }, []);

  const current = SECTIONS.find((s) => s.key === section) ?? SECTIONS[0];
  const locked = !!current.restricted && role === "Staff";
  const accentValid = form.accentColor === "" || isValidColor(form.accentColor);

  useEffect(() => {
    if (section !== "account" || locked || adminsLoaded) return;
    api.adminUsers
      .list()
      .then(({ admins: list }) => setAdmins(list))
      .catch((err) => setAdminError(err instanceof Error ? err.message : "Could not load admin accounts."))
      .finally(() => setAdminsLoaded(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, locked]);

  async function createAdmin(e: React.FormEvent) {
    e.preventDefault();
    setCreatingAdmin(true);
    setAdminError(null);
    setAdminCreated(false);
    try {
      const { admin } = await api.adminUsers.create(newAdmin);
      setAdmins((current) => [...current, admin]);
      setNewAdmin(EMPTY_NEW_ADMIN);
      setAdminCreated(true);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Could not create the admin account.");
    } finally {
      setCreatingAdmin(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (section === "branding" && !accentValid) {
      setError(`Enter a valid colour (${ACCENT_HINT}).`);
      return;
    }
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const patch =
        section === "store"
          ? { storeName: form.storeName, supportEmail: form.supportEmail }
          : section === "branding"
          ? { accentColor: form.accentColor }
          : section === "shipping"
          ? {
              ...(parseOptionalNumber(form.freeShippingThreshold) !== undefined
                ? { freeShippingThreshold: parseOptionalNumber(form.freeShippingThreshold) }
                : {}),
            }
          : null;
      if (patch) {
        await api.storeSettings.update(patch);
        setSaved(true);
        if (section === "branding") router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  }

  const canSave = !locked && ["store", "branding", "shipping"].includes(section);

  if (!loaded) return null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Settings</h1>
        <div className="flex items-center gap-2 rounded-full border border-border-input p-1">
          {(["Owner", "Staff"] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRole(r)}
              className={cx("rounded-full px-3 py-1.5 text-sm font-medium", role === r ? "bg-accent text-accent-contrast" : "text-text-muted")}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-[220px_1fr]">
        <nav className="flex flex-col gap-1">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              onClick={() => {
                setSaved(false);
                setError(null);
                router.push(`/admin/settings?section=${s.key}`);
              }}
              className={cx("flex items-center justify-between rounded-chip px-3 py-2.5 text-left text-sm font-medium", section === s.key ? "bg-mto-chip-bg text-accent-text" : "text-text hover:bg-bg")}
            >
              {s.label}
              {s.restricted && <Lock className="h-3.5 w-3.5 text-text-muted" />}
            </button>
          ))}
        </nav>

        {section === "account" ? (
          <div className="rounded-card bg-surface p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold">{current.label}</h2>
            {locked ? (
              <p className="flex items-center gap-2 text-sm text-text-muted">
                <Lock className="h-4 w-4" /> This section is read-only for Staff accounts. Switch to Owner to make changes.
              </p>
            ) : (
              <div className="flex flex-col gap-6">
                <ul className="flex flex-col gap-2">
                  {admins.length === 0 && adminsLoaded && <li className="text-sm text-text-muted">No admin accounts created yet.</li>}
                  {admins.map((admin) => (
                    <li key={admin.id} className="flex items-center justify-between rounded-chip border border-border px-4 py-2.5">
                      <div>
                        <p className="text-sm font-semibold">{admin.name}</p>
                        <p className="text-xs text-text-muted">{admin.email}</p>
                      </div>
                      <span className="text-xs text-text-muted">Since {new Date(admin.createdAt).toLocaleDateString()}</span>
                    </li>
                  ))}
                </ul>

                <form onSubmit={createAdmin} className="flex max-w-md flex-col gap-4 border-t border-border pt-5">
                  <p className="text-xs text-text-muted">
                    Create a login for a new admin, then share the password with them yourself — there is no public admin sign-up.
                  </p>
                  <Field id="new-admin-name" label="Full name" value={newAdmin.name} onChange={(e) => setNewAdmin({ ...newAdmin, name: e.target.value })} />
                  <Field id="new-admin-email" label="Email" type="email" value={newAdmin.email} onChange={(e) => setNewAdmin({ ...newAdmin, email: e.target.value })} />
                  <Field
                    id="new-admin-password"
                    label="Temporary password"
                    type="text"
                    value={newAdmin.password}
                    onChange={(e) => setNewAdmin({ ...newAdmin, password: e.target.value })}
                    hint="At least 8 characters. Share this with the new admin yourself."
                  />
                  {adminError && <p className="text-sm text-error-text">{adminError}</p>}
                  {adminCreated && !adminError && <p className="text-sm font-semibold text-success-text">✓ Admin account created</p>}
                  <Button type="submit" disabled={creatingAdmin} className="self-start">
                    {creatingAdmin ? "Creating…" : "Create admin"}
                  </Button>
                </form>
              </div>
            )}
          </div>
        ) : (
        <form onSubmit={save} className="rounded-card bg-surface p-5 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold">{current.label}</h2>
          {locked ? (
            <p className="flex items-center gap-2 text-sm text-text-muted">
              <Lock className="h-4 w-4" /> This section is read-only for Staff accounts. Switch to Owner to make changes.
            </p>
          ) : (
            <div className="flex flex-col gap-4 max-w-md">
              {section === "store" && (
                <>
                  <Field id="store-name" label="Store name" value={form.storeName} onChange={(e) => setForm({ ...form, storeName: e.target.value })} />
                  <Field id="store-email" label="Support email" placeholder="support@hamzaone.store" value={form.supportEmail} onChange={(e) => setForm({ ...form, supportEmail: e.target.value })} />
                </>
              )}
              {section === "branding" && (
                <div className="flex items-start gap-3">
                  <div className="flex-1">
                    <Field
                      id="accent"
                      label="Accent colour"
                      placeholder="#F97316"
                      value={form.accentColor}
                      onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                      hint={!form.accentColor || accentValid ? ACCENT_HINT : undefined}
                      error={form.accentColor && !accentValid ? `Not a valid colour — use ${ACCENT_HINT}` : undefined}
                    />
                  </div>
                  {/* Native colour pickers only understand solid #RRGGBB (no alpha) —
                      this seeds from the current value when possible and always writes a
                      plain hex string back, so it's a shortcut for the common case, not a
                      replacement for typing an rgba() value by hand. The input is rendered
                      2x oversized and clipped by the parent's overflow-hidden, since Chrome/
                      Edge draw unremovable chrome/padding around <input type="color">
                      otherwise — this is the standard trick to get a clean square swatch. */}
                  <div
                    className="mt-[30px] h-12 w-12 shrink-0 overflow-hidden rounded-[12px] border border-border-input"
                    title="Pick a colour"
                  >
                    <input
                      type="color"
                      aria-label="Pick an accent colour"
                      value={(() => {
                        const parsed = parseColor(form.accentColor);
                        return parsed ? toHexString(parsed) : "#F97316";
                      })()}
                      onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                      className="h-[200%] w-[200%] -translate-x-1/4 -translate-y-1/4 cursor-pointer border-0 p-0"
                    />
                  </div>
                </div>
              )}
              {section === "shipping" && (
                <>
                  <p className="text-sm text-text-muted">
                    Shipping cost is quoted live from Skyfleet for the customer&apos;s actual pincode and package
                    weight — there&apos;s no manual flat rate to set here. If Skyfleet can&apos;t quote a route (not
                    serviceable, or temporarily unreachable), checkout falls back to a fixed ₹{FALLBACK_SHIPPING.standard}
                    /₹{FALLBACK_SHIPPING.express} rate built into the code, not something editable from this page.
                  </p>
                  <Field
                    id="free-shipping-threshold"
                    label="Free standard shipping above (₹)"
                    type="number"
                    placeholder="1000"
                    value={form.freeShippingThreshold}
                    onChange={(e) => setForm({ ...form, freeShippingThreshold: e.target.value })}
                    hint="Orders at or above this subtotal get free standard shipping, overriding Skyfleet's real quote. Express shipping is never free."
                  />
                </>
              )}
              {section === "notifications" && <p className="text-sm text-text-muted">Email notifications are sent for new orders, low stock and custom creation requests.</p>}
            </div>
          )}
          {error && <p className="mt-3 text-sm text-error-text">{error}</p>}
          {saved && !error && <p className="mt-3 text-sm font-semibold text-success-text">✓ Settings saved</p>}
          {canSave && (
            <Button type="submit" className="mt-4" disabled={saving || (section === "branding" && !accentValid)}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
          )}
        </form>
        )}
      </div>
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense>
      <SettingsContent />
    </Suspense>
  );
}
