import type { MetadataRoute } from "next";
import { getAllProducts } from "@/lib/catalog";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = SITE.url;

  const staticPaths = [
    "",
    "/shop",
    "/about",
    "/contact",
    "/track-order",
    "/shipping",
    "/returns",
    "/privacy",
    "/terms",
  ];

  const staticEntries = staticPaths.map(
    (p): MetadataRoute.Sitemap[number] => ({
      url: `${base}${p}`,
      changeFrequency: "weekly",
      priority: p === "" ? 1 : 0.6,
    }),
  );

  const productEntries = (await getAllProducts()).map(
    (product): MetadataRoute.Sitemap[number] => ({
      url: `${base}/products/${product.slug}`,
      changeFrequency: "weekly",
      priority: 0.8,
    }),
  );

  return [...staticEntries, ...productEntries];
}
