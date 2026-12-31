import { revalidateTag } from "next/cache";
import { getAuthKV, getUserFromRequestCookie } from "@/lib/server/auth";
import { getKV, getWorkerEnv } from "@/lib/server/kv";
import { deleteProduct, getProductBySlug, updateProduct } from "@/lib/server/products-store";
import { takeRestockSubscribers } from "@/lib/server/restock-notify-store";
import { sendBackInStockEmail } from "@/lib/server/email-templates/restock";
import { takeLaunchSubscribers } from "@/lib/server/launch-notify-store";
import { sendProductLaunchedEmail } from "@/lib/server/email-templates/launch";
import { isProductOutOfStock, type Product } from "@/data/products";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const env = await getWorkerEnv();
  const kv = getKV(env, "DATA_KV");
  if (!kv) {
    return Response.json({ error: "Catalog storage is not configured." }, { status: 503 });
  }

  const product = await getProductBySlug(kv, slug);
  if (!product) {
    return Response.json({ error: "Product not found" }, { status: 404 });
  }
  if (product.published === false) {
    const authKv = await getAuthKV();
    const user = authKv ? await getUserFromRequestCookie(authKv, request) : null;
    if (user?.role !== "admin") {
      return Response.json({ error: "Product not found" }, { status: 404 });
    }
  }
  return Response.json(
    { product },
    { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } },
  );
}

export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const authKv = await getAuthKV();
  const user = authKv ? await getUserFromRequestCookie(authKv, request) : null;
  if (!user || user.role !== "admin") {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const env = await getWorkerEnv();
  const kv = getKV(env, "DATA_KV");
  if (!kv) {
    return Response.json({ error: "Catalog storage is not configured." }, { status: 503 });
  }

  const patch = (await request.json().catch(() => null)) as Partial<Product> | null;
  if (!patch) {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (patch.colors !== undefined) {
    if (!Array.isArray(patch.colors) || patch.colors.length === 0) {
      return Response.json({ error: "At least one colour is required." }, { status: 400 });
    }
    if (
      !patch.colors.every(
        (c): c is { name: string; hex: string } =>
          typeof c === "object" && c !== null && typeof c.name === "string" && c.name.trim().length > 0 && typeof c.hex === "string" && c.hex.trim().length > 0,
      )
    ) {
      return Response.json({ error: "Each colour needs a name and a hex value." }, { status: 400 });
    }
    if (patch.colors.some((c) => /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c.name.trim()))) {
      return Response.json({ error: "Colour names must be descriptive, not a hex code." }, { status: 400 });
    }
  }

  const existing = await getProductBySlug(kv, slug);
  const product = await updateProduct(kv, slug, patch);
  if (!product) {
    return Response.json({ error: "Product not found" }, { status: 404 });
  }
  revalidateTag("products", { expire: 0 });
  revalidateTag(`product:${slug}`, { expire: 0 });

  if (existing && isProductOutOfStock(existing) && !isProductOutOfStock(product)) {
    const subscribers = await takeRestockSubscribers(kv, slug);
    await Promise.all(
      subscribers.map((email) =>
        sendBackInStockEmail(env, { email, productName: product.name, productSlug: product.slug }).catch((error) =>
          console.error("Could not send a back-in-stock email.", error),
        ),
      ),
    );
  }

  if (existing?.comingSoon && !product.comingSoon) {
    const subscribers = await takeLaunchSubscribers(kv, slug);
    await Promise.all(
      subscribers.map((email) =>
        sendProductLaunchedEmail(env, { email, productName: product.name, productSlug: product.slug }).catch((error) =>
          console.error("Could not send a product-launched email.", error),
        ),
      ),
    );
  }

  return Response.json({ product });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const authKv = await getAuthKV();
  const user = authKv ? await getUserFromRequestCookie(authKv, request) : null;
  if (!user || user.role !== "admin") {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const env = await getWorkerEnv();
  const kv = getKV(env, "DATA_KV");
  if (!kv) {
    return Response.json({ error: "Catalog storage is not configured." }, { status: 503 });
  }

  const removed = await deleteProduct(kv, slug);
  if (!removed) {
    return Response.json({ error: "Product not found" }, { status: 404 });
  }
  revalidateTag("products", { expire: 0 });
  revalidateTag(`product:${slug}`, { expire: 0 });
  return Response.json({ message: "Product deleted." });
}
