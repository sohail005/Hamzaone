"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/lib/format";

const ITEMS = [
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
  { href: "/faq", label: "FAQ" },
  { href: "/shipping-policy", label: "Shipping policy" },
  { href: "/return-policy", label: "Returns and refunds" },
  { href: "/privacy-policy", label: "Privacy policy" },
  { href: "/terms", label: "Terms and conditions" },
];

export function InfoSideNav() {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1 rounded-card bg-surface p-3 shadow-sm">
      {ITEMS.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={pathname === item.href ? "page" : undefined}
          className={cx("rounded-chip px-3 py-2.5 text-sm font-medium", pathname === item.href ? "bg-mto-chip-bg text-accent-text" : "text-text hover:bg-bg")}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
