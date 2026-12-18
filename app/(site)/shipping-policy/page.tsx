import type { Metadata } from "next";
import { Truck, Clock, PackageSearch } from "lucide-react";
import { PolicyPage, PolicySection } from "@/components/PolicyPage";

export const metadata: Metadata = { title: "Shipping Policy" };

export default function ShippingPolicyPage() {
  return (
    <PolicyPage title="Shipping policy">
      <PolicySection icon={Truck} title="Shipping costs">
        We ship across India. Standard shipping costs ₹79 and is free on orders above ₹1,499. Express shipping costs ₹149.
      </PolicySection>
      <PolicySection icon={Clock} title="Dispatch timelines">
        Orders are dispatched within 3–6 business days of production completing (estimate), and delivery timelines vary by destination.
      </PolicySection>
      <PolicySection icon={PackageSearch} title="Order tracking">
        You&apos;ll receive tracking details by email and SMS once your order ships.
      </PolicySection>
    </PolicyPage>
  );
}
