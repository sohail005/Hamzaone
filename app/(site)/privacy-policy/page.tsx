import type { Metadata } from "next";
import { Database, ShieldCheck, Mail } from "lucide-react";
import { PolicyPage, PolicySection } from "@/components/PolicyPage";
import { SUPPORT_EMAIL } from "@/data/site";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPolicyPage() {
  return (
    <PolicyPage title="Privacy policy">
      <PolicySection icon={Database} title="Information we collect">
        We collect the information needed to process your orders: name, contact details, shipping address and payment status.
      </PolicySection>
      <PolicySection icon={ShieldCheck} title="How we use your data">
        We never sell your personal data. Uploaded 3D models are used solely to produce your custom print request.
      </PolicySection>
      <PolicySection icon={Mail} title="Data requests">
        For data requests, contact {SUPPORT_EMAIL}.
      </PolicySection>
    </PolicyPage>
  );
}
