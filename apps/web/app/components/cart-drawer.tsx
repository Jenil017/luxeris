import { Link } from "react-router";
import { useEffect } from "react";
import { useCart } from "./cart-context";
import { formatINR } from "@lux/core/format";
import { BagIcon, MinusIcon, PlusIcon, XIcon } from "@lux/ui/icons";
import { FREE_SHIP_THRESHOLD } from "@lux/core/shipping";

export default function CartDrawer() {
  const {
    isOpen,
    closeCart,
    lines,
    count,
    subtotal,
    updateQty,
    removeItem,
  } = useCart();

  // Close on Escape + lock background scroll while open.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCart();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [isOpen, closeCart]);

  if (!isOpen) return null;

  const remaining = Math.max(0, FREE_SHIP_THRESHOLD - subtotal);

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Shopping bag">
      <button
        type="button"
        aria-label="Close bag"
        onClick={closeCart}
        className="absolute inset-0 bg-ink/40 backdrop-blur-sm"
      />
      <div className="animate-drawer-in absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-cream shadow-lift">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-display text-xl">
            Your Bag{count > 0 ? ` (${count})` : ""}
          </h2>
          <button
            type="button"
            onClick={closeCart}
            aria-label="Close"
            className="p-1 text-muted transition-colors hover:text-ink"
          >
            <XIcon size={22} />
          </button>
        </div>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <BagIcon size={40} className="text-line" />
            <p className="text-muted">Your bag is empty.</p>
            <Link
              to="/shop"
              onClick={closeCart}
              className="rounded-full bg-primary px-6 py-3 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
            >
              Start shopping
            </Link>
          </div>
        ) : (
          <>
            <div className="border-b border-line px-5 py-3 text-center text-xs text-muted">
              {remaining > 0 ? (
                <>Add {formatINR(remaining)} more for free shipping</>
              ) : (
                <span className="text-leaf">You&apos;ve unlocked free shipping ✦</span>
              )}
            </div>

            <ul className="flex-1 divide-y divide-line overflow-y-auto px-5">
              {lines.map((line) => (
                <li key={line.key} className="flex gap-4 py-4">
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-cream-dark">
                    <img
                      src={line.image}
                      alt={line.name}
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex flex-1 flex-col">
                    <div className="flex justify-between gap-2">
                      <p className="text-sm font-medium leading-snug">
                        {line.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeItem(line.key)}
                        aria-label={`Remove ${line.name}`}
                        className="-mr-2 -mt-2 flex h-10 w-10 shrink-0 items-center justify-center text-muted transition-colors hover:text-primary"
                      >
                        <XIcon size={16} />
                      </button>
                    </div>
                    {line.variantLabel ? (
                      <p className="text-xs text-muted">{line.variantLabel}</p>
                    ) : null}
                    <div className="mt-auto flex items-center justify-between pt-2">
                      <div className="flex items-center rounded-full border border-line">
                        <button
                          type="button"
                          onClick={() => updateQty(line.key, line.qty - 1)}
                          aria-label="Decrease quantity"
                          className="p-1.5 text-muted transition-colors hover:text-ink"
                        >
                          <MinusIcon size={15} />
                        </button>
                        <span className="w-7 text-center text-sm">{line.qty}</span>
                        <button
                          type="button"
                          onClick={() => updateQty(line.key, line.qty + 1)}
                          aria-label="Increase quantity"
                          className="p-1.5 text-muted transition-colors hover:text-ink"
                        >
                          <PlusIcon size={15} />
                        </button>
                      </div>
                      <span className="text-sm font-semibold">
                        {formatINR(line.price * line.qty)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="border-t border-line px-5 py-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted">Subtotal</span>
                <span className="text-lg font-semibold">
                  {formatINR(subtotal)}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted">
                Shipping & taxes calculated at checkout.
              </p>
              <Link
                to="/checkout"
                onClick={closeCart}
                className="mt-4 flex w-full items-center justify-center rounded-full bg-primary px-6 py-3.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
              >
                Checkout
              </Link>
              <Link
                to="/cart"
                onClick={closeCart}
                className="mt-2 flex w-full items-center justify-center py-2 text-sm text-muted transition-colors hover:text-ink"
              >
                View full bag
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
