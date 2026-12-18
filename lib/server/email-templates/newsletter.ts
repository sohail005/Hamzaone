import { sendEmail, type EmailEnv } from "@/lib/server/email";
import { baseTemplate, siteUrl } from "./orders";

export async function sendNewsletterWelcomeEmail(env: EmailEnv, params: { email: string }) {
  const shopUrl = `${siteUrl()}/shop`;
  const html = baseTemplate(
    "You're subscribed",
    `<p>Thanks for subscribing to HamzaOne updates — we'll email you when new collections and drops land. No spam, unsubscribe anytime.</p>`,
    shopUrl,
    "Shop now",
  );
  await sendEmail(env, {
    to: params.email,
    subject: "You're subscribed to HamzaOne updates",
    html,
    text: `Thanks for subscribing to HamzaOne updates — we'll email you when new collections and drops land. Shop now at ${shopUrl}.`,
  });
}
