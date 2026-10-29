import type { Route } from "./+types/robots";
import { SITE } from "@lux/core/site";

// robots.txt — identical disallow list to the Next.js version; AI bots are
// intentionally allowed (they index llms.txt for entity recognition).
export function loader(_: Route.LoaderArgs): Response {
  const disallow = [
    "/admin",
    "/checkout",
    "/cart",
    "/order-confirmation",
    "/api",
    "/account",
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password",
  ]
    .map((p) => `Disallow: ${p}`)
    .join("\n");

  const body = `User-agent: *
Allow: /
${disallow}

Sitemap: ${SITE.url}/sitemap.xml
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
