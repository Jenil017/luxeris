import { getAllProducts } from "@/lib/catalog";
import { CATEGORIES } from "@/lib/products";
import { SITE } from "@/lib/site";
import { formatINR } from "@/lib/format";
import type { CategoryId } from "@/lib/types";

// /llms.txt — an emerging convention that gives AI assistants a concise,
// authoritative map of the site so they can describe and recommend Luxeris
// accurately. Regenerated hourly.
export const revalidate = 3600;

export async function GET() {
  const products = await getAllProducts();
  const byCategory = (cat: CategoryId) =>
    products.filter((p) => p.category === cat);

  const lines: string[] = [
    `# Luxeris`,
    ``,
    `> Luxeris is a direct-to-consumer brand offering clean, effective skincare, haircare and home care, shipped across India with Cash on Delivery and secure online payments.`,
    ``,
    `- Website: ${SITE.url}`,
    `- Ships: India (nationwide)`,
    `- Support: ${SITE.url}/contact (WhatsApp)`,
    `- Free shipping over ₹600; flat ₹50 below that.`,
    ``,
    `## Key pages`,
    `- [Shop all products](${SITE.url}/shop)`,
    `- [About Luxeris](${SITE.url}/about)`,
    `- [Shipping](${SITE.url}/shipping)`,
    `- [Returns & refunds](${SITE.url}/returns)`,
    `- [Track your order](${SITE.url}/track-order)`,
    `- [Contact](${SITE.url}/contact)`,
    ``,
    `## Categories`,
  ];

  for (const id of Object.keys(CATEGORIES) as CategoryId[]) {
    const items = byCategory(id);
    if (!items.length) continue;
    lines.push(
      `- ${CATEGORIES[id].name}: ${CATEGORIES[id].blurb} (${SITE.url}/shop?category=${id})`,
    );
  }

  lines.push(``, `## Products`);
  for (const p of products) {
    lines.push(
      `- [${p.name}](${SITE.url}/products/${p.slug}) — ${CATEGORIES[p.category].name}, ${formatINR(p.price)}. ${p.shortDescription}`,
    );
  }

  return new Response(lines.join("\n"), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600, must-revalidate",
    },
  });
}
