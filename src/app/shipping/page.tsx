import type { Metadata } from "next";
import LegalPage from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Shipping Policy",
  description: "How and when Luxeris orders are shipped across India.",
};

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
            "Orders are processed within 1–2 business days. Delivery typically takes 3–7 business days depending on your location.",
            "You'll receive tracking details by email and SMS once your order is dispatched.",
          ],
        },
        {
          heading: "Shipping charges",
          body: [
            "Shipping is free on all orders over ₹699. A flat fee of ₹49 applies to orders below that amount.",
          ],
        },
        {
          heading: "Cash on Delivery",
          body: [
            "Cash on Delivery is available across most serviceable pincodes. Simply select it at checkout.",
          ],
        },
        {
          heading: "Delays",
          body: [
            "Occasionally, deliveries may be delayed due to weather, courier issues or public holidays. If your order is significantly delayed, reach out and we'll help track it down.",
          ],
        },
      ]}
    />
  );
}
