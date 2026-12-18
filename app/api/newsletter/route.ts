import { checkRateLimit, getAuthKV } from "@/lib/server/auth";
import { addNewsletterSubscriber } from "@/lib/server/admin-store";
import { getKV, getWorkerEnv, isRecord } from "@/lib/server/kv";
import { sendNewsletterWelcomeEmail } from "@/lib/server/email-templates/newsletter";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  const authKv = await getAuthKV();
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  if (authKv) {
    const allowed = await checkRateLimit(authKv, `newsletter-subscribe:${ip}`, 10);
    if (!allowed) {
      return Response.json({ error: "Too many requests. Try again in a minute." }, { status: 429 });
    }
  }

  const body: unknown = await request.json().catch(() => null);
  const email = isRecord(body) && typeof body.email === "string" ? body.email.trim() : "";
  if (!EMAIL_RE.test(email)) {
    return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const env = await getWorkerEnv();
  const dataKv = getKV(env, "DATA_KV");
  if (!dataKv) {
    return Response.json({ error: "Something went wrong. Try again." }, { status: 503 });
  }
  await addNewsletterSubscriber(dataKv, email);
  await sendNewsletterWelcomeEmail(env, { email }).catch((error) => console.error("Could not send the newsletter welcome email.", error));

  return Response.json({ ok: true });
}
