import type { Metadata } from "next";
import { CUSTOM_CREATION_FAQS } from "@/data/customCreations";
import { PolicyPage } from "@/components/PolicyPage";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Answers about production, shipping and custom creation requests at HamzaOne.",
};

export default async function FaqPage() {
  const faqs = CUSTOM_CREATION_FAQS;

  return (
    <PolicyPage title="FAQ" subtitle="Production, shipping and custom prints in plain words" notice={null}>
      <div className="grid grid-cols-1 gap-3 py-6 sm:grid-cols-2">
        {faqs.map((f: { category: string; q: string; a: string }) => (
          <div key={f.q} className="rounded-card border border-border bg-bg p-4">
            <p className="text-xs font-semibold uppercase text-text-muted">{f.category}</p>
            <p className="mt-1 text-sm font-medium text-text">{f.q}</p>
            <p className="mt-2 text-sm text-text-muted">{f.a}</p>
          </div>
        ))}
      </div>
    </PolicyPage>
  );
}
