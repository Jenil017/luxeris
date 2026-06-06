import type { Metadata } from "next";
import LegalPage from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Returns & Refunds",
  description: "Luxeris returns and refunds policy.",
};

export default function ReturnsPage() {
  return (
    <LegalPage
      title="Returns & Refunds"
      updated="June 2026"
      intro="Your satisfaction matters. If something isn't right, we're here to help."
      sections={[
        {
          heading: "Return window",
          body: [
            "Unopened, unused products in their original packaging can be returned within 7 days of delivery.",
            "For hygiene and safety reasons, opened skincare and personal-care products cannot be returned unless they arrived damaged or defective.",
          ],
        },
        {
          heading: "Damaged or wrong items",
          body: [
            "If your order arrives damaged, defective, or incorrect, contact us within 48 hours of delivery with a photo and your order reference. We'll arrange a replacement or refund.",
          ],
        },
        {
          heading: "Refunds",
          body: [
            "Approved refunds are processed to your original payment method within 5–7 business days. For Cash on Delivery orders, we'll collect your bank/UPI details to issue the refund.",
          ],
        },
        {
          heading: "How to start a return",
          body: [
            "Email hello@luxeris.in or message us on WhatsApp with your order reference and reason. We'll guide you through the next steps.",
          ],
        },
      ]}
    />
  );
}
