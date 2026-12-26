// One place to build a page's <head> tags. React Router replaces (not merges)
// parent meta, so every route returns the full set via pageMeta().
import { SITE } from "@lux/core/site";

const DEFAULT_TITLE = "Luxeris — Skincare, Haircare & Home Care";
const DEFAULT_DESCRIPTION =
  "Luxeris pomegranate night creams, rosemary shampoo and home care essentials. Our own label from Bhavnagar, Gujarat, delivered across India with Cash on Delivery.";
const SOCIAL_DESCRIPTION =
  "Pomegranate night creams and everyday essentials from Luxeris, delivered across India.";

export interface PageMetaInput {
  /** Page title; rendered as "<title> · Luxeris". Omit for the home page. */
  title?: string;
  description?: string;
  /** Path for the canonical URL, e.g. "/shop". Omit to skip canonical. */
  path?: string;
  /** Absolute or root-relative social image. Defaults to /og.png. */
  image?: string;
  type?: "website" | "product";
  noindex?: boolean;
}

export function pageMeta(input: PageMetaInput = {}) {
  const title = input.title ? `${input.title} · ${SITE.name}` : DEFAULT_TITLE;
  const description = input.description ?? DEFAULT_DESCRIPTION;
  const socialDescription = input.description ?? SOCIAL_DESCRIPTION;
  const image = new URL(input.image ?? "/og.png", SITE.url).toString();
  const url = input.path ? new URL(input.path, SITE.url).toString() : undefined;

  return [
    { title },
    { name: "description", content: description },
    { property: "og:title", content: input.title ?? DEFAULT_TITLE },
    { property: "og:description", content: socialDescription },
    { property: "og:type", content: input.type ?? "website" },
    { property: "og:site_name", content: SITE.name },
    { property: "og:locale", content: "en_IN" },
    { property: "og:image", content: image },
    ...(url ? [{ property: "og:url", content: url }, { tagName: "link", rel: "canonical", href: url }] : []),
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: input.title ?? DEFAULT_TITLE },
    { name: "twitter:description", content: socialDescription },
    { name: "twitter:image", content: image },
    ...(input.noindex ? [{ name: "robots", content: "noindex, nofollow" }] : []),
  ];
}
