import type { Metadata } from "next";
import LegalPage from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Luxeris collects and uses your information.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="June 2026"
      intro="We respect your privacy and only collect what we need to fulfil your orders and improve your experience."
      sections={[
        {
          heading: "Information we collect",
          body: [
            "When you place an order we collect your name, contact details, shipping address and order information. Payment details are handled securely by our payment partner (Cashfree) and are never stored by us.",
          ],
        },
        {
          heading: "How we use it",
          body: [
            "To process and deliver your orders, provide support, send order updates, and — only with your consent — share offers and news.",
          ],
        },
        {
          heading: "Sharing",
          body: [
            "We share information only with the partners needed to run the store — couriers, payment and analytics providers — and never sell your data.",
          ],
        },
        {
          heading: "Your choices",
          body: [
            "You can request access to or deletion of your data, and unsubscribe from marketing at any time, by emailing hello@luxeris.in.",
          ],
        },
      ]}
    />
  );
}
