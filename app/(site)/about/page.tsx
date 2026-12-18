import Link from "next/link";
import type { Metadata } from "next";
import { Lightbulb, Package, ShieldCheck, Rocket } from "lucide-react";
import { Button } from "@/components/Button";
import { PolicyPage, PolicySection } from "@/components/PolicyPage";

export const metadata: Metadata = {
  title: "About",
  description: "HamzaOne designs and 3D prints ready-made home, desk and personalised goods, made in India.",
};

export default function AboutPage() {
  return (
    <PolicyPage
      title="About HamzaOne"
      subtitle="Your Ideas. Made Real."
      notice={null}
      footer={
        <div className="mt-8 flex flex-col items-center gap-3 text-center">
          <p className="text-base text-text-muted">Have an idea in mind? We&apos;ll design and print it for you.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/shop"><Button>Shop the collection</Button></Link>
            <Link href="/custom-creations"><Button variant="outline">Start a custom creation</Button></Link>
          </div>
        </div>
      }
    >
      <PolicySection icon={Lightbulb} title="Where we started">
        HamzaOne began with a single 3D printer and a love for good design — turning a hobby into a small studio that designs and prints objects people actually use.
      </PolicySection>
      <PolicySection icon={Package} title="What we make">
        A catalogue of ready-made home decor, desk accessories and personalised gifts, plus fully custom prints designed from your own photos or sketches.
      </PolicySection>
      <PolicySection icon={ShieldCheck} title="How we work">
        Every order is printed in-house in India, hand-finished and quality-checked before it&apos;s packed — nothing is outsourced.
      </PolicySection>
      <PolicySection icon={Rocket} title="Where we're headed">
        We&apos;re still a small, hands-on studio by design — growing slowly so every print gets the attention it deserves.
      </PolicySection>
    </PolicyPage>
  );
}
