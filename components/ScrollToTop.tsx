"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

// Next's built-in scroll-to-top on navigation can fail to stick when the new
// page is shorter than the scroll offset on the page you navigated from (e.g.
// clicking a footer link while scrolled near the bottom of a long page) —
// this forces it explicitly on every route change.
export function ScrollToTop() {
  const pathname = usePathname();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}
