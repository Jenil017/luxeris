// Central site config.

/**
 * Canonical storefront origin used for SEO metadata, canonical URLs, JSON-LD,
 * email links and the payment return URL. `SITE_URL` comes from the worker's
 * vars (API) and is inlined at build time into the web bundle (vite `define`).
 */
const SITE_URL = (process.env.SITE_URL || "https://luxeris.in").replace(/\/+$/, "");

// Name and origin only. Contact details, address and shipping rules are store
// settings the admin edits (`store.ts` / `settings.ts`).
export const SITE = {
  name: "Luxeris",
  url: SITE_URL,
};
