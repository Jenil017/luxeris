import type { Route } from "./+types/sitemap";
import { getAllProducts } from "@lux/core/catalog";
import { CATEGORIES } from "@lux/core/products";
import { SITE } from "@lux/core/site";
import type { CategoryId } from "@lux/core/types";

// XML sitemap — regenerated on each request (edge cached by Cloudflare).
export async function loader(_: Route.LoaderArgs): Promise<Response> {
  const base = SITE.url;
  const now = new Date().toISOString();

  const staticPaths = [
    { path: "", priority: "1.0" },
    { path: "/shop", priority: "0.6" },
    { path: "/about", priority: "0.6" },
    { path: "/contact", priority: "0.6" },
    { path: "/track-order", priority: "0.6" },
    { path: "/shipping", priority: "0.6" },
    { path: "/returns", priority: "0.6" },
    { path: "/privacy", priority: "0.6" },
    { path: "/terms", priority: "0.6" },
  ];

  const categoryEntries = (Object.keys(CATEGORIES) as CategoryId[]).map(
    (id) => ({
      url: `${base}/shop?category=${id}`,
      priority: "0.7",
    }),
  );

  const products = await getAllProducts();
  const productEntries = products.flatMap((product) => {
    const images = product.gallery?.length ? product.gallery : [product.image];
    const imgTags = images
      .map(
        (src) =>
          `    <image:image><image:loc>${base}${escXml(src)}</image:loc></image:image>`,
      )
      .join("\n");
    return {
      url: `${base}/products/${product.slug}`,
      priority: "0.8",
      images: imgTags,
    };
  });

  const urlset = [
    ...staticPaths.map(
      ({ path, priority }) =>
        `  <url><loc>${base}${path}</loc><lastmod>${now}</lastmod><changefreq>weekly</changefreq><priority>${priority}</priority></url>`,
    ),
    ...categoryEntries.map(
      ({ url, priority }) =>
        `  <url><loc>${escXml(url)}</loc><lastmod>${now}</lastmod><changefreq>weekly</changefreq><priority>${priority}</priority></url>`,
    ),
    ...productEntries.map(
      ({ url, priority, images }) =>
        `  <url>\n    <loc>${escXml(url)}</loc>\n    <lastmod>${now}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>${priority}</priority>\n${images}\n  </url>`,
    ),
  ].join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urlset}
</urlset>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, must-revalidate",
    },
  });
}

function escXml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
