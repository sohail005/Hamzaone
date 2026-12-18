import type { Metadata } from "next";
import { Undo2, Hammer, Wallet } from "lucide-react";
import { PolicyPage, PolicySection } from "@/components/PolicyPage";

export const metadata: Metadata = { title: "Returns & Refunds" };

export default function ReturnPolicyPage() {
  return (
    <PolicyPage title="Returns and refunds">
      <PolicySection icon={Undo2} title="Return eligibility">
        Ready-made products can be returned within 7 days of delivery if unused and in original packaging.
      </PolicySection>
      <PolicySection icon={Hammer} title="Custom orders">
        Custom and personalised prints are made to order and are not eligible for return unless the item arrives defective or damaged.
      </PolicySection>
      <PolicySection icon={Wallet} title="Refund processing">
        Refunds are processed to the original payment method within 5–7 business days of approval.
      </PolicySection>
    </PolicyPage>
  );
}
