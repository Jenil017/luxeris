import type { Route } from "./+types/shipping";
import { pageMeta } from "~/lib/meta";
import LegalPage from "~/components/legal-page";

export const meta: Route.MetaFunction = () =>
  pageMeta({
    title: "Shipping Policy",
    description: "How and when Luxeris orders are shipped across India.",
    path: "/shipping",
  });

export default function ShippingPage() {
  return (
    <LegalPage
      title="Shipping Policy"
      updated="June 2026"
      intro="We ship across India. Here's what to expect once you place an order."
      sections={[
        {
          heading: "Delivery time",
          body: [
            "Orders are usually dispatched within 1–2 business days. Once on its way, delivery typically takes 3–7 business days depending on your location.",
            "You can track your order any time from your account, and we'll keep you posted as it moves.",
          ],
        },
        {
          heading: "Shipping charges",
          body: [
            "Shipping is free on all orders of ₹600 and above. For orders below ₹600, a flat fee of ₹50 applies.",
          ],
        },
        {
          heading: "Payment & Cash on Delivery",
          body: [
            "Cash on Delivery is available across most serviceable pincodes at no extra charge — just choose it at checkout. You can also pay online via Cashfree (UPI, cards, net banking and wallets).",
          ],
        },
        {
          heading: "Delays",
          body: [
            "Occasionally deliveries slow down due to weather, courier backlogs or public holidays. If your order seems stuck, message us on WhatsApp and we'll chase it up with our delivery partners.",
          ],
        },
      ]}
    />
  );
}
