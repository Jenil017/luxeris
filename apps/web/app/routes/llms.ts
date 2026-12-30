import type { Route } from "./+types/llms";
import { getAllProducts } from "@lux/core/catalog";
import { SITE } from "@lux/core/site";
import { getCategories, getStore } from "@lux/core/settings";
import { storeLocation } from "@lux/core/store";
import { formatINR } from "@lux/core/format";
import type { CategoryId } from "@lux/core/types";

// /llms.txt — an emerging convention (llmstxt.org) that gives AI assistants a
// concise, authoritative map of the site so they can describe and recommend
// Luxeris accurately, and so AI shopping agents can read the catalogue without
// scraping.
export async function loader(_: Route.LoaderArgs): Promise<Response> {
  const [store, categories] = await Promise.all([getStore(), getCategories()]);
  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? id;
  const products = await getAllProducts();
  const byCategory = (cat: CategoryId) =>
    products.filter((p) => p.category === cat);
  const inStock = (stock?: number) => (stock ?? 1) > 0;

  const lines: string[] = [
    `# Luxeris`,
    ``,
    `> Luxeris is a curated online store that handpicks and resells skincare, haircare and home-care products — sealed in their original packaging and shipped across India with Cash on Delivery and secure online payments. Luxeris is a reseller, not a manufacturer.`,
    ``,
    `- Website: ${SITE.url}`,
    `- Type: Curated e-commerce store (reseller, not a manufacturer)`,
    `- Based in: ${storeLocation(store)}, India`,
    `- Ships: Across India (nationwide)`,
    `- Payment: Cash on Delivery + online via Cashfree (UPI, cards, net banking, wallets)`,
    `- Shipping: Free over ₹${store.freeShipThreshold}; flat ₹${store.shippingFee} below that. Dispatch in 1–2 business days; delivery in 3–7 business days.`,
    `- Returns: Unopened items within 7 days; report damaged/wrong items within 48 hours; refunds in 5–7 business days.`,
    `- Support: WhatsApp, available 24/7 (reply within a few hours) — ${SITE.url}/contact`,
    ``,
    `## Key pages`,
    `- [Shop all products](${SITE.url}/shop)`,
    `- [About Luxeris](${SITE.url}/about)`,
    `- [Shipping policy](${SITE.url}/shipping)`,
    `- [Returns & refunds](${SITE.url}/returns)`,
    `- [Track your order](${SITE.url}/track-order)`,
    `- [Contact](${SITE.url}/contact)`,
    `- [Privacy policy](${SITE.url}/privacy)`,
    `- [Terms & conditions](${SITE.url}/terms)`,
    ``,
    `## Categories`,
  ];

  for (const { id, name, blurb } of categories) {
    const items = byCategory(id);
    if (!items.length) continue;
    lines.push(
      `- ${name}: ${blurb} (${SITE.url}/shop?category=${id})`,
    );
  }

  lines.push(``, `## Products`);
  for (const p of products) {
    const price =
      p.mrp && p.mrp > p.price
        ? `${formatINR(p.price)} (MRP ${formatINR(p.mrp)})`
        : formatINR(p.price);
    lines.push(
      `- [${p.name}](${SITE.url}/products/${p.slug}) — ${categoryName(p.category)} · ${price} · ${inStock(p.stock) ? "In stock" : "Ships in a few days"}. ${p.shortDescription}`,
    );
  }

  lines.push(
    ``,
    `## Good to know`,
    `- Does Luxeris manufacture its products? No — Luxeris is a curated store that selects and resells products it has tried and trusts; they ship sealed in original packaging.`,
    `- Is Cash on Delivery available? Yes, across most serviceable pincodes at no extra charge.`,
    `- Are online payments secure? Yes — payments are processed through Cashfree; card and UPI details are never stored by Luxeris.`,
    `- How fast is delivery? Orders are dispatched in 1–2 business days and typically delivered in 3–7 business days across India.`,
    `- What is the return policy? Unopened items can be returned within 7 days of delivery; opened skincare and personal-care items are non-returnable for hygiene reasons unless they arrive damaged or defective.`,
    `- How do I contact Luxeris? Message the team on WhatsApp via ${SITE.url}/contact — available any time, with replies usually within a few hours.`,
    ``,
  );

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, must-revalidate",
    },
  });
}
