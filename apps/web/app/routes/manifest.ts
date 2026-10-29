import type { Route } from "./+types/manifest";

// Web app manifest — identical content to the Next.js version.
export function loader(_: Route.LoaderArgs): Response {
  const manifest = {
    name: "Luxeris — Skincare, Haircare & Home Care",
    short_name: "Luxeris",
    description:
      "A handpicked edit of skincare, haircare and home care, shipped across India with Cash on Delivery.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fbfcf8",
    theme_color: "#3b6b47",
    lang: "en-IN",
    categories: ["shopping", "lifestyle"],
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      {
        src: "/icon-maskable.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };

  return new Response(JSON.stringify(manifest), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
