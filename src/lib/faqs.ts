import type { CategoryId } from "./types";

export interface Faq {
  q: string;
  a: string;
}

export const GENERAL_FAQS: Faq[] = [
  {
    q: "Do you make these products yourselves?",
    a: "No — Luxeris is a curated store. We handpick and resell products we've tried and trust, rather than manufacturing them ourselves. Everything ships sealed in its original packaging.",
  },
  {
    q: "Do you ship across India?",
    a: "Yes — we ship nationwide. Shipping is free on orders of ₹600 and above; a flat ₹50 applies below that. Orders are usually delivered within 3–7 business days.",
  },
  {
    q: "Is Cash on Delivery available?",
    a: "Yes. Choose Cash on Delivery at checkout and pay in cash when your order arrives, or pay online via Cashfree — UPI, cards, net banking and wallets.",
  },
  {
    q: "Are online payments secure?",
    a: "Yes. Online payments are processed securely through Cashfree. We never see or store your card or UPI details.",
  },
  {
    q: "What is your return policy?",
    a: "Unopened products can be returned within 7 days of delivery. If something arrives damaged, message us within 48 hours and we'll make it right. See our Returns & Refunds page for details.",
  },
  {
    q: "How can I track my order?",
    a: "You can track your order any time from your account. We'll also keep you posted as it ships — and you can message us on WhatsApp for an update whenever you like.",
  },
];

export const CATEGORY_FAQS: Record<CategoryId, Faq[]> = {
  skincare: [
    {
      q: "How often should I use the night cream?",
      a: "Apply at night after cleansing. If it contains retinol, start with 3 nights a week and build up gradually as your skin adjusts.",
    },
    {
      q: "Is it suitable for sensitive skin?",
      a: "Retinol-with-bakuchiol formulas tend to renew skin with less irritation, so they suit most skin types. If your skin is very sensitive, patch test first and ease in slowly.",
    },
    {
      q: "Do I need sunscreen?",
      a: "Yes — always follow with a broad-spectrum SPF in the morning, especially while using retinol.",
    },
  ],
  haircare: [
    {
      q: "How often should I use the shampoo?",
      a: "Use it 3–4 times a week, massaging into the scalp and leaving it on for 1–2 minutes before rinsing.",
    },
    {
      q: "When will I see results?",
      a: "Hair care is gradual — most people notice less shedding and fuller-feeling hair within 6–8 weeks of consistent use.",
    },
    {
      q: "Is it gentle for daily use?",
      a: "The rosemary shampoo is a gentler, naturally-derived formula that cleanses without stripping, so it's fine for regular use.",
    },
  ],
  homecare: [
    {
      q: "How do I use the cleaning tablets?",
      a: "Drop one tablet into the drain or toilet bowl, let it foam for 10–15 minutes, then flush or rinse with water.",
    },
    {
      q: "Are they safe for pipes and septic tanks?",
      a: "Yes, they're formulated for regular use in standard plumbing and septic systems.",
    },
    {
      q: "How often should I use them?",
      a: "For best results, use weekly to keep drains free-flowing and your bathroom fresh.",
    },
  ],
  wellness: [
    {
      q: "How do I use it?",
      a: "Follow the directions on the pack. For ear drops, tilt your head, apply the suggested number of drops, and stay still for a minute.",
    },
    {
      q: "Is it suitable for everyone?",
      a: "These are everyday wellness products, not a substitute for medical treatment. If you have a medical condition or symptoms persist, please consult a doctor.",
    },
    {
      q: "When will I notice a difference?",
      a: "Results vary from person to person. Consistent use as directed gives the best experience.",
    },
  ],
};
