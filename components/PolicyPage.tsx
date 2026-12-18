import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Info } from "lucide-react";

const SYSTEM_FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

const DEFAULT_NOTICE = (
  <div className="flex items-start gap-3 rounded-chip bg-mto-chip-bg px-4 py-3 text-sm text-accent-text">
    <Info className="mt-0.5 h-4 w-4 shrink-0" />
    <span className="italic">Template text — lawyer review pending.</span>
  </div>
);

const DEFAULT_FOOTER = (
  <p className="mt-8 text-center text-base text-text-muted">
    Questions? <Link href="/contact" className="font-semibold text-accent-text">Contact us</Link>.
  </p>
);

export function PolicyPage({
  title,
  subtitle = "Legal Information & Notices",
  notice = DEFAULT_NOTICE,
  footer = DEFAULT_FOOTER,
  children,
}: {
  title: string;
  subtitle?: string;
  notice?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-bg py-16" style={{ fontFamily: SYSTEM_FONT_STACK }}>
      <div className="mx-auto max-w-3xl px-6">
        <div className="text-center">
          <h1 className="text-4xl font-bold tracking-tight text-text sm:text-5xl">{title}</h1>
          <p className="mt-3 text-lg text-text-muted">{subtitle}</p>
        </div>

        <div className="mt-10 rounded-card bg-surface p-6 shadow-sm sm:p-10">
          {notice}
          <div className={notice ? "mt-8 flex flex-col divide-y divide-border" : "flex flex-col divide-y divide-border"}>{children}</div>
        </div>

        {footer}
      </div>
    </div>
  );
}

export function PolicySection({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex gap-4 py-6 first:pt-0 last:pb-0">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-chip bg-mto-chip-bg text-accent-text">
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <h2 className="text-lg font-semibold text-text">{title}</h2>
        <p className="mt-1.5 leading-relaxed text-text-muted">{children}</p>
      </div>
    </section>
  );
}
