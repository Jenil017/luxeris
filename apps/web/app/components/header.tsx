import { Link, useLocation } from "react-router";
import { useEffect, useState } from "react";
import { useCart } from "./cart-context";
import { FREE_SHIP_THRESHOLD } from "@lux/core/shipping";
import { formatINR } from "@lux/core/format";
import { BagIcon, MenuIcon, UserIcon, XIcon } from "@lux/ui/icons";
import { Logo } from "./logo";

const NAV = [
  { href: "/shop", label: "Shop all" },
  { href: "/shop?category=skincare", label: "Skincare" },
  { href: "/shop?category=haircare", label: "Haircare" },
  { href: "/shop?category=homecare", label: "Home care" },
  { href: "/shop?category=wellness", label: "Wellness" },
  { href: "/about", label: "About" },
];

export default function Header() {
  const { count, hydrated, openCart } = useCart();
  const { pathname, search } = useLocation();
  // Menu remembers the page it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const showCount = hydrated && count > 0;
  const here = pathname + search;
  const menuOpen = openOn === here;

  // Lock page scroll and listen for Escape while the menu is open.
  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-[var(--z-sticky)] border-b border-line bg-cream/90 backdrop-blur-md">
      <p className="bg-primary px-4 py-2 text-center text-xs font-medium text-cream">
        Cash on Delivery across India · Free delivery over {formatINR(FREE_SHIP_THRESHOLD)}
      </p>

      <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto_1fr] items-center px-2 sm:px-4 md:flex md:justify-between md:gap-8 md:px-6">
        <button
          type="button"
          className="flex size-11 items-center justify-center text-ink md:hidden"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          onClick={() => setOpenOn(menuOpen ? null : here)}
        >
          {menuOpen ? <XIcon size={24} /> : <MenuIcon size={24} />}
        </button>

        <Link
          to="/"
          viewTransition
          className="py-2 text-ink"
          aria-label="Luxeris home"
        >
          <Logo className="block h-[26px] w-auto md:h-[30px]" />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {NAV.map((item) => (
            <NavLink key={item.href} item={item} active={here === item.href} />
          ))}
        </nav>

        <div className="flex items-center justify-end">
          <Link
            to="/account"
            aria-label="My account"
            className="flex size-11 items-center justify-center text-ink transition-colors hover:text-primary"
          >
            <UserIcon size={22} />
          </Link>
          <button
            type="button"
            onClick={openCart}
            className="relative flex size-11 items-center justify-center text-ink transition-colors hover:text-primary"
            aria-label={`Open bag${showCount ? `, ${count} ${count === 1 ? "item" : "items"}` : ""}`}
          >
            <BagIcon size={23} />
            {showCount ? (
              <span
                key={count}
                className="animate-pop absolute right-0.5 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold tabular-nums text-cream"
              >
                {count}
              </span>
            ) : null}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav
          id="mobile-menu"
          aria-label="Main"
          className="animate-fade-up absolute inset-x-0 top-full h-[calc(100dvh-100%)] overflow-y-auto border-t border-line bg-cream px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2 md:hidden"
        >
          <ul>
            {NAV.map((item) => (
              <li key={item.href} className="border-b border-line">
                <Link
                  to={item.href}
                  className={`flex min-h-14 items-center font-display text-2xl ${
                    here === item.href ? "text-primary" : "text-ink"
                  }`}
                  aria-current={here === item.href ? "page" : undefined}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <ul className="mt-6 space-y-1 text-sm text-muted">
            <li>
              <Link to="/track-order" className="flex min-h-11 items-center">
                Track an order
              </Link>
            </li>
            <li>
              <Link to="/contact" className="flex min-h-11 items-center">
                Contact us
              </Link>
            </li>
          </ul>
        </nav>
      ) : null}
    </header>
  );
}

function NavLink({ item, active }: { item: (typeof NAV)[number]; active: boolean }) {
  return (
    <Link
      to={item.href}
      viewTransition
      aria-current={active ? "page" : undefined}
      className={`relative px-3 py-3 text-sm transition-colors hover:text-primary ${
        active ? "text-primary" : "text-ink"
      } after:absolute after:inset-x-3 after:bottom-2 after:h-px after:origin-left after:bg-current after:transition-transform after:duration-300 ${
        active ? "after:scale-x-100" : "after:scale-x-0 hover:after:scale-x-100"
      }`}
    >
      {item.label}
    </Link>
  );
}
