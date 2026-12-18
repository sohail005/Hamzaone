import { getKV, getWorkerEnv } from "@/lib/server/kv";
import { getProductBySlug } from "@/lib/server/products-store";
import { addRestockSubscriber } from "@/lib/server/restock-notify-store";

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = (await request.json().catch(() => null)) as { email?: string } | null;
  const email = body?.email?.trim() ?? "";
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const env = await getWorkerEnv();
  const kv = getKV(env, "DATA_KV");
  if (!kv) {
    return Response.json({ error: "This isn't available right now." }, { status: 503 });
  }

  const product = await getProductBySlug(kv, slug);
  if (!product) {
    return Response.json({ error: "Product not found." }, { status: 404 });
  }

  await addRestockSubscriber(kv, slug, email);
  return Response.json({ subscribed: true });
}
