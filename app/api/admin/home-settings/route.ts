import { revalidatePath } from "next/cache";
import { getKV, getWorkerEnv } from "@/lib/server/kv";
import { getHomeSettings, updateHomeSettings } from "@/lib/server/home-settings-store";
import { requireAdmin } from "@/lib/server/require-admin";

export async function GET() {
  const env = await getWorkerEnv();
  const kv = getKV(env, "DATA_KV");
  if (!kv) {
    return Response.json({ error: "Settings storage is not configured." }, { status: 503 });
  }
  try {
    const settings = await getHomeSettings(kv);
    return Response.json({ settings });
  } catch (error) {
    console.error("Failed to load home settings", error);
    return Response.json({ error: "Could not load home settings." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;

  const env = await getWorkerEnv();
  const kv = getKV(env, "DATA_KV");
  if (!kv) {
    return Response.json({ error: "Settings storage is not configured." }, { status: 503 });
  }

  const patch = (await request.json().catch(() => null)) as { heroImageKeys?: string[] } | null;
  if (!patch || !Array.isArray(patch.heroImageKeys)) {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  try {
    const settings = await updateHomeSettings(kv, {
      heroImageKeys: patch.heroImageKeys.filter((key): key is string => typeof key === "string" && key.length > 0),
    });
    revalidatePath("/");
    return Response.json({ settings });
  } catch (error) {
    console.error("Failed to update home settings", error);
    return Response.json({ error: "Could not save home settings." }, { status: 500 });
  }
}
