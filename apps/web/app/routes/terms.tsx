import type { Route } from "./+types/terms";
import { pageMeta } from "~/lib/meta";
import LegalPage from "~/components/legal-page";

export const meta: Route.MetaFunction = () =>
  pageMeta({
    title: "Terms & Conditions",
    description: "The terms governing use of the Luxeris website.",
    path: "/terms",
  });

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms & Conditions"
      updated="June 2026"
      intro="Luxeris is an online store run as a sole proprietorship based in Bhavnagar, Gujarat, India. By using this website and placing an order, you agree to the terms below."
      sections={[
        {
          heading: "Who we are",
          body: [
            "Luxeris curates and resells carefully selected skincare, haircare and home-care products. We are not the manufacturer of these products — they are sourced from third parties and sold to you in their original, sealed packaging.",
          ],
        },
        {
          heading: "Products & pricing",
          body: [
            "We describe products as accurately as we can. Packaging, colours and minor formulation details may change at the manufacturer's discretion. Prices are in INR and inclusive of applicable taxes, and may change without notice.",
          ],
        },
        {
          heading: "Orders",
          body: [
            "All orders are subject to acceptance and availability. We may cancel an order and issue a full refund if a product is unavailable or a genuine pricing error has occurred.",
          ],
        },
        {
          heading: "Use of products",
          body: [
            "Please use products as directed on their packaging — read the instructions, patch test where advised, and discontinue use if irritation occurs. For any medical concern, consult a qualified professional.",
          ],
        },
        {
          heading: "Liability & governing law",
          body: [
            "To the fullest extent permitted by law, Luxeris is not liable for indirect or consequential losses arising from use of the website or products.",
            "These terms are governed by the laws of India, and any disputes are subject to the jurisdiction of the courts of Bhavnagar, Gujarat.",
          ],
        },
        {
          heading: "Contact",
          body: [
            "Questions about these terms? Reach us on WhatsApp from our Contact page.",
          ],
        },
      ]}
    />
  );
}
