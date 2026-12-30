import type { CategoryId } from "./types";

export interface Faq {
  q: string;
  a: string;
}

export const GENERAL_FAQS: Faq[] = [
  {
    q: "Is Luxeris your own brand?",
    a: "Yes. Luxeris is our own label from Bhavnagar, Gujarat, and this website is where we sell directly to you. Every product ships sealed, with the batch number and manufacturer details printed on the pack.",
  },
  {
    q: "Do you ship across India?",
    a: "Yes, anywhere in India. Delivery is free on orders of ₹600 and above, and a flat ₹50 below that. Orders usually arrive within 3–7 business days.",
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
    a: "Open Track an order and enter your order number and email, or see it in your account if you're signed in. You can also message us on WhatsApp for an update.",
  },
];

export const CATEGORY_FAQS: Partial<Record<CategoryId, Faq[]>> = {
  skincare: [
    {
      q: "How often should I use the night cream?",
      a: "Apply at night after cleansing. If it contains retinol, start with 3 nights a week and build up gradually as your skin adjusts.",
    },
    {
      q: "Is it suitable for sensitive skin?",
      a: "Patch test first: apply a little behind your ear or on your inner arm and wait 24 hours. If your skin is very sensitive, start with 2 nights a week and build up slowly.",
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
      a: "Hair care is gradual. Give it at least 6–8 weeks of regular use before you judge it; results vary from person to person.",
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
      a: "Use them only as directed on the pack. If your plumbing is old or you have a septic tank, check the pack instructions before first use.",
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
