import type { Metadata } from "next";
import { Receipt, Palette, Settings } from "lucide-react";
import { PolicyPage, PolicySection } from "@/components/PolicyPage";

export const metadata: Metadata = { title: "Terms & Conditions" };

export default function TermsPage() {
  return (
    <PolicyPage title="Terms and conditions">
      <PolicySection icon={Receipt} title="Pricing and payment">
        By placing an order on HamzaOne, you agree to pay the listed price including applicable taxes and shipping.
      </PolicySection>
      <PolicySection icon={Palette} title="Product appearance">
        Product colours may vary slightly from on-screen renders due to printing and lighting conditions.
      </PolicySection>
      <PolicySection icon={Settings} title="Custom orders">
        Custom print requests are quoted individually and production begins only after you accept the quote and pay.
      </PolicySection>
    </PolicyPage>
  );
}
