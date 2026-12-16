import type { Metadata } from "next";
import { Manrope, Inter } from "next/font/google";
import { headers } from "next/headers";
import { getKV, getWorkerEnv } from "@/lib/server/kv";
import { getStoreSettings } from "@/lib/server/store-settings-store";
import { parseColor, shade, tint, contrastColor, toRgbaString } from "@/lib/color";
import "./globals.css";

async function getAccentVars(): Promise<React.CSSProperties | undefined> {
  try {
    const env = await getWorkerEnv();
    const kv = getKV(env, "DATA_KV");
    if (!kv) return undefined;
    const { accentColor } = await getStoreSettings(kv);
    if (!accentColor) return undefined;
    const color = parseColor(accentColor);
    if (!color) return undefined;
    return {
      "--accent": toRgbaString(color),
      "--accent-hover": toRgbaString(shade(color, -0.15)),
      "--accent-text": toRgbaString(shade(color, -0.4)),
      "--accent-contrast": contrastColor(color),
      "--mto-chip-bg": toRgbaString(tint(color, 0.85)),
    } as React.CSSProperties;
  } catch {
    return undefined;
  }
}

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://hamzaone.pages.dev").trim().replace(/\/$/, "");

export const revalidate = 60;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "HamzaOne — Your Ideas. Made Real.",
    template: "%s | HamzaOne",
  },
  description: "Custom 3D printing and ready-made printed goods, made in India.",
  openGraph: {
    siteName: "HamzaOne",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
  },
};

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "HamzaOne",
  url: SITE_URL,
  logo: `${SITE_URL}/HamzaOne_Logo.webp`,
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [accentVars, nonce] = await Promise.all([getAccentVars(), headers().then((h) => h.get("x-nonce") ?? undefined)]);
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${inter.variable} h-full antialiased`}
      style={accentVars}
    >
      <body className="min-h-full flex flex-col bg-bg text-text">
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}
