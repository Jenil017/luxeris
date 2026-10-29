// Central site config.

/**
 * Canonical storefront origin used for SEO metadata, canonical URLs, JSON-LD,
 * email links and the payment return URL. `SITE_URL` comes from the worker's
 * vars (API) and is inlined at build time into the web bundle (vite `define`).
 */
const SITE_URL = (process.env.SITE_URL || "https://luxeris.in").replace(/\/+$/, "");

// WhatsApp support number, digits only, country code first.
const WHATSAPP = "917046245404";

export const SITE = {
  name: "Luxeris",
  url: SITE_URL,
  whatsapp: WHATSAPP,
  // Public support email — left empty until the domain/inbox is finalised, so a
  // placeholder address is never shown or emitted in structured data.
  email: "",
  // Where we operate from — shown on the Contact and legal pages.
  location: "Bhavnagar, Gujarat",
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
