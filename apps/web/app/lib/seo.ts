// Centralised structured-data (JSON-LD) builders. Rich, accurate schema is what
// earns rich results in Google and lets AI assistants identify Luxeris as an
// entity and cite its products. Keep these in sync with the catalog.
import { SITE } from "@lux/core/site";
import { CATEGORIES } from "@lux/core/products";
import { shippingFor } from "@lux/core/shipping";
import type { Product } from "@lux/core/types";
import type { Faq } from "@lux/core/faqs";

const ORG_ID = `${SITE.url}/#organization`;
const WEBSITE_ID = `${SITE.url}/#website`;

const BRAND_DESCRIPTION =
  "Luxeris is a curated store for skincare, haircare and home care — a handpicked edit of genuine products, shipped across India with Cash on Delivery.";

/** The brand entity. Referenced by @id from WebSite and every Product offer. */
export function organizationLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORG_ID,
    name: SITE.name,
    url: SITE.url,
    logo: `${SITE.url}/icon.svg`,
    image: `${SITE.url}/opengraph-image`,
    description: BRAND_DESCRIPTION,
    areaServed: { "@type": "Country", name: "India" },
    address: {
      "@type": "PostalAddress",
      addressLocality: "Bhavnagar",
      addressRegion: "Gujarat",
      addressCountry: "IN",
    },
    ...(SITE.email ? { email: SITE.email } : {}),
  };
}

/** WebSite node + a SearchAction so Google can offer a sitelinks search box. */
export function websiteLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: SITE.name,
    url: SITE.url,
    description: BRAND_DESCRIPTION,
    publisher: { "@id": ORG_ID },
    inLanguage: "en-IN",
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE.url}/shop?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

/** Full Product schema with offer, seller and (only when present) ratings. */
export function productLd(product: Product) {
  const url = `${SITE.url}/products/${product.slug}`;
  const images = (
    product.gallery?.length ? product.gallery : [product.image]
  ).map((p) => `${SITE.url}${p}`);

  // Keep the price "valid" for a year out so Google doesn't warn on the offer.
  const priceValidUntil = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const ld: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: product.name,
    image: images,
    description: product.shortDescription,
    sku: product.slug,
    mpn: product.slug,
    brand: { "@type": "Brand", name: SITE.name },
    category: CATEGORIES[product.category].name,
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: "INR",
      price: product.price,
      priceValidUntil,
      availability:
        product.stock === 0
          ? "https://schema.org/OutOfStock"
          : "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@id": ORG_ID },
      // Genuine shipping + return terms — Google uses these for free-listing /
      // shopping rich results and to avoid "missing field" warnings.
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: {
          "@type": "MonetaryAmount",
          value: shippingFor(product.price),
          currency: "INR",
        },
        shippingDestination: {
          "@type": "DefinedRegion",
          addressCountry: "IN",
        },
        deliveryTime: {
          "@type": "ShippingDeliveryTime",
          handlingTime: {
            "@type": "QuantitativeValue",
            minValue: 1,
            maxValue: 2,
            unitCode: "DAY",
          },
          transitTime: {
            "@type": "QuantitativeValue",
            minValue: 3,
            maxValue: 7,
            unitCode: "DAY",
          },
        },
      },
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "IN",
        returnPolicyCategory:
          "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: 7,
      },
    },
  };

  // Only emit ratings we actually have — a 0-count aggregateRating is invalid.
  if (product.reviewCount > 0 && product.rating > 0) {
    ld.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: product.rating,
      reviewCount: product.reviewCount,
      bestRating: 5,
      worstRating: 1,
    };
  }

  return ld;
}

/** A breadcrumb trail (Home › Shop › Category › Product). */
export function breadcrumbLd(items: { name: string; url: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: `${SITE.url}${it.url}`,
    })),
  };
}

/** FAQ rich-result markup from a list of Q&A pairs. */
export function faqLd(items: Faq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

/** An ordered list of products for a shop / category listing page. */
export function itemListLd(products: Product[], name: string) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: products.length,
    itemListElement: products.map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: p.name,
      url: `${SITE.url}/products/${p.slug}`,
    })),
  };
}
