import type { Route } from "./+types/privacy";
import { pageMeta } from "~/lib/meta";
import LegalPage from "~/components/legal-page";

export const meta: Route.MetaFunction = () =>
  pageMeta({
    title: "Privacy Policy",
    description: "How Luxeris collects and uses your information.",
    path: "/privacy",
  });

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="June 2026"
      intro="We respect your privacy and collect only what we need to process your orders and improve your experience."
      sections={[
        {
          heading: "Information we collect",
          body: [
            "When you place an order we collect your name, contact details, shipping address and order details. Online payments are handled securely by our payment partner, Cashfree — your full card or UPI details are never seen or stored by us.",
          ],
        },
        {
          heading: "How we use it",
          body: [
            "To process and deliver your orders, provide support and send you order updates. We only send offers or news if you've chosen to receive them.",
          ],
        },
        {
          heading: "Sharing",
          body: [
            "We share information only with the partners needed to run the store — our delivery partners and payment provider — and we never sell your data.",
          ],
        },
        {
          heading: "Your choices",
          body: [
            "You can ask us to access or delete your data, or opt out of marketing, at any time — just message us on WhatsApp from our Contact page.",
          ],
        },
      ]}
    />
  );
}
