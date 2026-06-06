import type { CategoryId } from "./types";

export interface Faq {
  q: string;
  a: string;
}

export const GENERAL_FAQS: Faq[] = [
  {
    q: "Do you ship across India?",
    a: "Yes — we ship nationwide. Shipping is free on orders over ₹699; a flat ₹49 applies below that. Orders are typically delivered in 3–7 business days.",
  },
  {
    q: "Is Cash on Delivery available?",
    a: "Yes. You can choose Cash on Delivery at checkout and pay in cash when your order arrives, or pay online via UPI, cards, net banking and wallets.",
  },
  {
    q: "Are online payments secure?",
    a: "Absolutely. Payments are processed securely through Cashfree. We never see or store your card or UPI details.",
  },
  {
    q: "What is your return policy?",
    a: "Unopened products can be returned within 7 days of delivery. If something arrives damaged, contact us and we'll make it right. See our Returns & Refunds page for details.",
  },
  {
    q: "How can I track my order?",
    a: "Once your order ships, you'll receive tracking details by email and SMS. You can also reach us anytime on WhatsApp for an update.",
  },
];

export const CATEGORY_FAQS: Record<CategoryId, Faq[]> = {
  skincare: [
    {
      q: "How often should I use the night cream?",
      a: "Apply at night after cleansing. If it contains retinol, start 3 nights a week and build up as your skin adjusts.",
    },
    {
      q: "Is it suitable for sensitive skin?",
      a: "Our formulas pair retinol with bakuchiol to renew skin with less irritation, making them suitable for most skin types. Patch test first if you're highly sensitive.",
    },
    {
      q: "Do I need sunscreen?",
      a: "Yes — always follow with a broad-spectrum SPF in the morning, especially when using retinol.",
    },
  ],
  haircare: [
    {
      q: "How often should I use the shampoo?",
      a: "Use 3–4 times a week, massaging into the scalp and leaving on for 1–2 minutes before rinsing.",
    },
    {
      q: "When will I see results?",
      a: "Hair care is gradual — most people notice less shedding and fuller-feeling hair within 6–8 weeks of consistent use.",
    },
    {
      q: "Is it gentle for daily use?",
      a: "Yes, it's a sulphate-considerate, naturally-derived formula that cleanses without stripping.",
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
