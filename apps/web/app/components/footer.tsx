import { Link } from "react-router";
import { SITE, whatsappConfigured, whatsappDisplay } from "@lux/core/site";
import { FREE_SHIP_THRESHOLD } from "@lux/core/shipping";
import { formatINR } from "@lux/core/format";
import { WhatsAppIcon } from "@lux/ui/icons";

const COLUMNS = [
  {
    title: "Shop",
    links: [
      { href: "/shop", label: "All products" },
      { href: "/shop?category=skincare", label: "Skincare" },
      { href: "/shop?category=haircare", label: "Haircare" },
      { href: "/shop?category=homecare", label: "Home care" },
      { href: "/shop?category=wellness", label: "Wellness" },
    ],
  },
  {
    title: "Help",
    links: [
      { href: "/track-order", label: "Track an order" },
      { href: "/shipping", label: "Shipping" },
      { href: "/returns", label: "Returns & refunds" },
      { href: "/contact", label: "Contact" },
    ],
  },
  {
    title: "Luxeris",
    links: [
      { href: "/about", label: "About us" },
      { href: "/privacy", label: "Privacy policy" },
      { href: "/terms", label: "Terms & conditions" },
    ],
  },
];

const PROMISES = [
  "Cash on Delivery",
  `Free delivery over ${formatINR(FREE_SHIP_THRESHOLD)}`,
  "7-day returns on unopened packs",
  "Payments secured by Cashfree",
];

export default function Footer() {
  return (
    <footer className="mt-24 bg-ink text-cream">
      <ul className="mx-auto flex max-w-7xl flex-wrap justify-center gap-x-8 gap-y-2 border-b border-cream/15 px-4 py-5 text-sm text-cream/85 sm:px-6">
        {PROMISES.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>

      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="max-w-sm">
          <Link to="/" aria-label="Luxeris home" className="inline-block">
            <img src="/brand/logo-light.svg" alt="" width={174} height={40} className="h-10 w-auto" loading="lazy" />
          </Link>
          <p className="mt-4 text-sm leading-relaxed text-cream/75">
            Pomegranate night creams, rosemary shampoo and home care essentials. Our own
            label, packed and shipped from {SITE.location}.
          </p>
          {whatsappConfigured ? (
            <a
              href={`https://wa.me/${SITE.whatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex min-h-11 items-center gap-2.5 rounded-full border border-cream/25 px-5 text-sm transition-colors hover:border-cream hover:bg-cream hover:text-ink"
            >
              <WhatsAppIcon size={18} /> WhatsApp {whatsappDisplay}
            </a>
          ) : null}
          {SITE.email ? (
            <p className="mt-3 text-sm text-cream/75">
              <a href={`mailto:${SITE.email}`} className="hover:text-cream">
                {SITE.email}
              </a>
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:contents">
          {COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h2 className="font-sans text-sm font-semibold tracking-normal text-cream">
                {col.title}
              </h2>
              <ul className="mt-3">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link
                      to={l.href}
                      className="flex min-h-10 items-center text-sm text-cream/75 transition-colors hover:text-cream"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>

      <div className="border-t border-cream/15">
        <p className="mx-auto max-w-7xl px-4 py-6 text-xs text-cream/70 sm:px-6">
          © {new Date().getFullYear()} Luxeris · {SITE.location}, India · Prices in INR,
          inclusive of taxes
        </p>
      </div>
    </footer>
  );
}
