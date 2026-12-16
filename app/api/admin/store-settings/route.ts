import { revalidatePath } from "next/cache";
import { getKV, getWorkerEnv } from "@/lib/server/kv";
import { getStoreSettings, updateStoreSettings, type StoreSettings } from "@/lib/server/store-settings-store";
import { requireAdmin } from "@/lib/server/require-admin";
import { isValidColor } from "@/lib/color";

export async function GET() {
  // Public: the storefront (cart/checkout shipping rates, site theming) reads
  // this too, so it can't be admin-gated the way PATCH is.
  const env = await getWorkerEnv();
  const kv = getKV(env, "DATA_KV");
  if (!kv) {
    return Response.json({ error: "Settings storage is not configured." }, { status: 503 });
  }
  try {
    const settings = await getStoreSettings(kv);
    return Response.json({ settings });
  } catch (error) {
    console.error("Failed to load store settings", error);
    return Response.json({ error: "Could not load store settings." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;

  const env = await getWorkerEnv();
  const kv = getKV(env, "DATA_KV");
  if (!kv) {
    return Response.json({ error: "Settings storage is not configured." }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as Partial<StoreSettings> | null;
  if (!body || typeof body !== "object") {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  // standardShipping/expressShipping are deliberately not settable here —
  // shipping cost always comes from a live Skyfleet quote, with a fixed,
  // code-level constant (lib/checkout-pricing.ts#FALLBACK_SHIPPING) as the
  // only fallback when Skyfleet can't quote a route. No admin-editable flat
  // rate exists anymore.
  const patch: Partial<StoreSettings> = {};
  if (typeof body.storeName === "string") patch.storeName = body.storeName;
  if (typeof body.supportEmail === "string") patch.supportEmail = body.supportEmail;
  // Accepts #RRGGBB or rgb()/rgba() — anything else is silently dropped
  // rather than stored as a value app/layout.tsx's getAccentVars() can't
  // parse (which would just make the brand color silently stop applying).
  if (typeof body.accentColor === "string" && (body.accentColor === "" || isValidColor(body.accentColor))) {
    patch.accentColor = body.accentColor;
  }
  if (typeof body.freeShippingThreshold === "number") patch.freeShippingThreshold = body.freeShippingThreshold;

  try {
    const settings = await updateStoreSettings(kv, patch);
    revalidatePath("/", "layout");
    return Response.json({ settings });
  } catch (error) {
    console.error("Failed to update store settings", error);
    return Response.json({ error: "Could not save store settings." }, { status: 500 });
  }
}
