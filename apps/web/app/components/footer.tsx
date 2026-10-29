import { Link } from "react-router";
import { TruckIcon, ShieldIcon, LeafIcon } from "@lux/ui/icons";

const COLUMNS = [
  {
    title: "Shop",
    links: [
      { href: "/shop", label: "All Products" },
      { href: "/shop?category=skincare", label: "Skincare" },
      { href: "/shop?category=haircare", label: "Haircare" },
      { href: "/shop?category=homecare", label: "Home Care" },
    ],
  },
  {
    title: "Help",
    links: [
      { href: "/track-order", label: "Track Order" },
      { href: "/shipping", label: "Shipping" },
      { href: "/returns", label: "Returns & Refunds" },
      { href: "/contact", label: "Contact" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "Our Story" },
      { href: "/privacy", label: "Privacy Policy" },
      { href: "/terms", label: "Terms & Conditions" },
    ],
  },
];

const TRUST = [
  { icon: TruckIcon, label: "Free shipping over ₹600" },
  { icon: ShieldIcon, label: "Secure payments" },
  { icon: LeafIcon, label: "Handpicked, genuine products" },
];

export default function Footer() {
  return (
    <footer className="mt-24 border-t border-line bg-cream-dark">
      {/* trust row */}
      <div className="border-b border-line">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 py-6 sm:grid-cols-3 sm:px-6">
          {TRUST.map(({ icon: Icon, label }) => (
            <div
              key={label}
              className="flex items-center justify-center gap-3 text-sm text-ink"
            >
              <Icon size={22} className="text-primary" />
              {label}
            </div>
          ))}
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-8 px-4 py-14 sm:px-6 md:grid-cols-5">
        <div className="col-span-2">
          <span className="font-display text-2xl">Luxeris</span>
          <p className="mt-3 max-w-xs text-sm text-muted">
            A handpicked edit of skincare, haircare and home care — genuine
            products we&apos;ve tried and trust, shipped across India.
          </p>
        </div>

        {COLUMNS.map((col) => (
          <div key={col.title}>
            <h4 className="eyebrow text-muted">{col.title}</h4>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((l) => (
                <li key={l.label}>
                  <Link
                    to={l.href}
                    className="text-sm text-ink transition-colors hover:text-primary"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-muted sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} Luxeris. All rights reserved.</p>
          <p>Shipped across India · Prices in INR</p>
        </div>
      </div>
    </footer>
  );
}
