import type { MetadataRoute } from "next";
import { getAllProducts } from "@/lib/catalog";
import { CATEGORIES } from "@/lib/products";
import { SITE } from "@/lib/site";
import type { CategoryId } from "@/lib/types";

// Regenerate hourly rather than on every request (faster, less load), while
// still picking up new products without a redeploy.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = SITE.url;
  const now = new Date();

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
      lastModified: now,
      changeFrequency: "weekly",
      priority: p === "" ? 1 : 0.6,
    }),
  );

  // Category listing pages — indexable landing pages for "skincare", etc.
  const categoryEntries = (Object.keys(CATEGORIES) as CategoryId[]).map(
    (id): MetadataRoute.Sitemap[number] => ({
      url: `${base}/shop?category=${id}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.7,
    }),
  );

  const productEntries = (await getAllProducts()).map(
    (product): MetadataRoute.Sitemap[number] => ({
      url: `${base}/products/${product.slug}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
      // Surface product imagery to Google Images for extra discovery.
      images: (product.gallery?.length ? product.gallery : [product.image]).map(
        (src) => `${base}${src}`,
      ),
    }),
  );

  return [...staticEntries, ...categoryEntries, ...productEntries];
}
