import { Link } from "react-router";
import { hasWhatsapp, phoneDisplay, storeLocation, whatsappLink } from "@lux/core/store";
import { formatINR } from "@lux/core/format";
import { WhatsAppIcon } from "@lux/ui/icons";
import { useCategories, useStore } from "~/lib/store";

const STATIC_COLUMNS = [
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

export default function Footer() {
  const store = useStore();
  const categories = useCategories();
  const location = storeLocation(store);
  const columns = [
    {
      title: "Shop",
      links: [{ href: "/shop", label: "All products" }, ...categories.map((c) => ({ href: `/shop?category=${c.id}`, label: c.name }))],
    },
    ...STATIC_COLUMNS,
  ];
  const promises = [
    ...(store.codEnabled ? ["Cash on Delivery"] : []),
    `Free delivery over ${formatINR(store.freeShipThreshold)}`,
    "7-day returns on unopened packs",
    "Payments secured by Cashfree",
  ];
  // Seller details required by the Consumer Protection (E-Commerce) Rules, 2020.
  const address = [store.address, location, store.pincode].filter(Boolean).join(", ");
  return (
    <footer className="mt-24 bg-ink text-cream">
      <ul className="mx-auto flex max-w-7xl flex-wrap justify-center gap-x-8 gap-y-2 border-b border-cream/15 px-4 py-5 text-sm text-cream/85 sm:px-6">
        {promises.map((p) => (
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
            label, packed and shipped from {location}.
          </p>
          {hasWhatsapp(store.whatsapp) ? (
            <a
              href={whatsappLink(store.whatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex min-h-11 items-center gap-2.5 rounded-full border border-cream/25 px-5 text-sm transition-colors hover:border-cream hover:bg-cream hover:text-ink"
            >
              <WhatsAppIcon size={18} /> WhatsApp {phoneDisplay(store.whatsapp)}
            </a>
          ) : null}
          {store.email ? (
            <p className="mt-3 text-sm text-cream/75">
              <a href={`mailto:${store.email}`} className="hover:text-cream">
                {store.email}
              </a>
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:contents">
          {columns.map((col) => (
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
        <div className="mx-auto max-w-7xl space-y-1.5 px-4 py-6 text-xs text-cream/70 sm:px-6">
          <p>
            {store.legalName}
            {address ? ` · ${address}` : ""}
            {store.gstin ? ` · GSTIN ${store.gstin}` : ""}
          </p>
          {store.grievanceName ? (
            <p>
              Grievance officer: {store.grievanceName}
              {store.grievanceEmail ? (
                <>
                  {" · "}
                  <a href={`mailto:${store.grievanceEmail}`} className="underline hover:text-cream">
                    {store.grievanceEmail}
                  </a>
                </>
              ) : null}
              {store.grievancePhone ? ` · ${store.grievancePhone}` : ""}
            </p>
          ) : null}
          <p>© {new Date().getFullYear()} {store.legalName} · Prices in INR, inclusive of taxes</p>
        </div>
      </div>
    </footer>
  );
}
