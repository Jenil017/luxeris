// Central site config.

/**
 * Canonical site origin used for SEO metadata, canonical URLs, JSON-LD and
 * email links. Resolution order:
 *   1. SITE_URL / NEXT_PUBLIC_SITE_URL (explicit override)
 *   2. Vercel's stable production domain, then the per-deployment URL
 *   3. a sane production default
 * A stale `localhost` override is ignored when actually running on Vercel, so
 * production can never leak dev URLs into the sitemap/robots/JSON-LD.
 */
function resolveSiteUrl(): string {
  const onVercel = !!process.env.VERCEL;
  const explicit = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit && !(onVercel && /localhost|127\.0\.0\.1/i.test(explicit))) {
    return explicit.replace(/\/+$/, "");
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL)
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "https://luxeris.in";
}

// WhatsApp number, digits only, country code first (e.g. 919876543210).
// Driven by env so a placeholder can never ship; left empty when unset.
const WHATSAPP = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "").replace(
  /\D/g,
  "",
);

export const SITE = {
  name: "Luxeris",
  url: resolveSiteUrl(),
  whatsapp: WHATSAPP,
  email: "hello@luxeris.in",
};

/**
 * True only when a real WhatsApp number is configured — at least 10 digits and
 * not the all-zeros placeholder. Guards against shipping a dead support link.
 */
export const whatsappConfigured =
  SITE.whatsapp.length >= 10 && !/^0+$/.test(SITE.whatsapp.replace(/^91/, ""));

/** Pretty Indian-format number for display, e.g. "+91 98765 43210". */
export const whatsappDisplay = (() => {
  const n = SITE.whatsapp;
  if (!whatsappConfigured) return "";
  if (n.startsWith("91") && n.length === 12)
    return `+91 ${n.slice(2, 7)} ${n.slice(7)}`;
  return `+${n}`;
})();
