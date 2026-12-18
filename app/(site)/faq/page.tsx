import Link from "next/link";
import type { Metadata } from "next";
import { CUSTOM_CREATION_FAQS } from "@/data/customCreations";
import { FaqAccordion } from "@/components/FaqAccordion";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Answers about production, shipping and custom creation requests at HamzaOne.",
};

function groupByCategory(faqs: { category: string; q: string; a: string }[]) {
  const groups: { category: string; items: { q: string; a: string }[] }[] = [];
  for (const { category, q, a } of faqs) {
    const group = groups.find((g) => g.category === category);
    if (group) group.items.push({ q, a });
    else groups.push({ category, items: [{ q, a }] });
  }
  return groups;
}

export default function FaqPage() {
  const groups = groupByCategory(CUSTOM_CREATION_FAQS);

  return (
    <div className="mx-auto min-h-screen max-w-5xl px-4 py-16 sm:px-6">
      <div className="text-center">
        <span className="eyebrow text-xs font-semibold uppercase tracking-[0.08em] text-text-muted">Help center</span>
        <h1 className="mt-2 font-display text-3xl font-bold text-text sm:text-4xl">FAQ</h1>
        <p className="mt-3 text-lg text-text-muted">Production, shipping and custom prints in plain words</p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2">
        {groups.map(({ category, items }) => (
          <div key={category}>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-text-muted">{category}</h2>
            <FaqAccordion items={items} cardClassName="bg-mto-chip-bg" />
          </div>
        ))}
      </div>

      <p className="mt-10 text-center text-base text-text-muted">
        Still have questions? <Link href="/contact" className="font-semibold text-accent-text">Contact us</Link>.
      </p>
    </div>
  );
}
