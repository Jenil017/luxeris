import type { Metadata } from "next";
import LegalPage from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "The terms governing use of the Luxeris website.",
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms & Conditions"
      updated="June 2026"
      intro="By using this website and placing an order, you agree to the following terms."
      sections={[
        {
          heading: "Products & pricing",
          body: [
            "We do our best to describe and price products accurately. Colours and packaging may vary slightly. Prices are in INR and inclusive of applicable taxes, and may change without notice.",
          ],
        },
        {
          heading: "Orders",
          body: [
            "All orders are subject to acceptance and availability. We reserve the right to cancel an order and issue a refund if a product is unavailable or a pricing error occurs.",
          ],
        },
        {
          heading: "Use of products",
          body: [
            "Our products are for personal use as directed. Please read the usage instructions and patch test where advised. Discontinue use if irritation occurs.",
          ],
        },
        {
          heading: "Liability",
          body: [
            "To the fullest extent permitted by law, Luxeris is not liable for indirect or consequential losses arising from use of the website or products.",
          ],
        },
      ]}
    />
  );
}
