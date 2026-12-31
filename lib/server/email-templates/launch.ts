import { sendEmail, type EmailEnv } from "@/lib/server/email";
import { escapeHtml } from "@/lib/server/html-escape";
import { baseTemplate, siteUrl } from "./orders";

export async function sendProductLaunchedEmail(
  env: EmailEnv,
  params: { email: string; productName: string; productSlug: string },
) {
  const productUrl = `${siteUrl()}/products/${params.productSlug}`;
  const html = baseTemplate(
    "It's here",
    `<p>Good news — <strong>${escapeHtml(params.productName)}</strong> has launched and is now available in the shop.</p>`,
    productUrl,
    "Shop now",
  );
  await sendEmail(env, {
    to: params.email,
    subject: `${params.productName} is now available`,
    html,
    text: `${params.productName} has launched and is now available in the shop. Shop now at ${productUrl}.`,
  });
}
