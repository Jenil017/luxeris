import type { Route } from "./+types/returns";
import { pageMeta } from "~/lib/meta";
import LegalPage from "~/components/legal-page";

export const meta: Route.MetaFunction = () =>
  pageMeta({
    title: "Returns & Refunds",
    description: "Luxeris returns and refunds policy.",
    path: "/returns",
  });

export default function ReturnsPage() {
  return (
    <LegalPage
      title="Returns & Refunds"
      updated="June 2026"
      intro="Your satisfaction matters. If something isn't right, we're here to make it right."
      sections={[
        {
          heading: "Return window",
          body: [
            "Unopened, unused products in their original packaging can be returned within 7 days of delivery.",
            "For hygiene and safety reasons, opened skincare and personal-care products can't be returned unless they arrived damaged or defective.",
          ],
        },
        {
          heading: "Damaged or wrong items",
          body: [
            "If your order arrives damaged, defective or incorrect, message us within 48 hours of delivery with a photo and your order number. We'll arrange a replacement or a refund — whichever you prefer.",
          ],
        },
        {
          heading: "Refunds",
          body: [
            "Approved refunds are processed to your original payment method within 5–7 business days. For Cash on Delivery orders, we'll collect your UPI or bank details to send the refund.",
          ],
        },
        {
          heading: "How to start a return",
          body: [
            "Message us on WhatsApp from our Contact page with your order number and the reason, and we'll guide you through the next steps.",
          ],
        },
      ]}
    />
  );
}
