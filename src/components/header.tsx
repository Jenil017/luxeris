"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCart } from "./cart-context";
import { BagIcon, MenuIcon, UserIcon, XIcon } from "./icons";

const NAV = [
  { href: "/shop", label: "Shop All" },
  { href: "/shop?category=skincare", label: "Skincare" },
  { href: "/shop?category=haircare", label: "Haircare" },
  { href: "/shop?category=homecare", label: "Home" },
  { href: "/about", label: "About" },
];

export default function Header() {
  const { count, hydrated, openCart } = useCart();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const showCount = hydrated && count > 0;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-cream/85 backdrop-blur-md">
      {/* Announcement bar */}
      <div className="bg-primary text-cream">
        <p className="mx-auto max-w-7xl px-4 py-2 text-center text-xs tracking-wide">
          Free shipping across India on orders over ₹600 · Cash on Delivery
          available
        </p>
      </div>

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
        {/* Mobile menu toggle */}
        <button
          type="button"
          className="md:hidden -ml-2 p-2 text-ink"
          aria-label="Open menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
        >
          {menuOpen ? <XIcon size={24} /> : <MenuIcon size={24} />}
        </button>

        {/* Wordmark */}
        <Link href="/" className="flex flex-col items-center md:items-start">
          <span className="font-display text-2xl leading-none tracking-tight text-ink">
            Luxeris
          </span>
          <span className="hidden text-[10px] uppercase tracking-[0.28em] text-muted md:block">
            Skin · Hair · Home
          </span>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-7 md:flex">
          {NAV.map((item) => {
            const active = pathname === item.href.split("?")[0] && pathname !== "/";
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`py-2 text-sm transition-colors hover:text-primary ${
                  active ? "text-primary" : "text-ink"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Account + Cart */}
        <div className="flex items-center gap-1">
          <Link
            href="/account"
            aria-label="My account"
            className="p-2 text-ink transition-colors hover:text-primary"
          >
            <UserIcon size={23} />
          </Link>
          <button
            type="button"
            onClick={openCart}
            className="relative p-2 text-ink transition-colors hover:text-primary"
            aria-label={`Open bag${showCount ? `, ${count} items` : ""}`}
          >
            <BagIcon size={24} />
            {showCount ? (
              <span
                key={count}
                className="animate-pop absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold text-cream"
              >
                {count}
              </span>
            ) : null}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {menuOpen ? (
        <div className="border-t border-line bg-cream md:hidden">
          <nav className="mx-auto flex max-w-7xl flex-col px-4 py-2">
            {NAV.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="border-b border-line/60 py-3 text-sm text-ink last:border-0"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
