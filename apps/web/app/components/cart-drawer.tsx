import { Link } from "react-router";
import { useEffect, useRef } from "react";
import { useCart } from "./cart-context";
import { formatINR } from "@lux/core/format";
import { BagIcon, MinusIcon, PlusIcon, XIcon } from "@lux/ui/icons";
import { useStore } from "~/lib/store";
import { lineLimit } from "~/lib/cart-store";

export default function CartDrawer() {
  const { isOpen, closeCart, lines, count, subtotal, updateQty, removeItem } = useCart();
  const { freeShipThreshold } = useStore();
  const ref = useRef<HTMLDialogElement>(null);

  // Native modal dialog: focus moves in, is trapped, Escape closes it, and
  // focus returns to the bag button on close.
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  const remaining = Math.max(0, freeShipThreshold - subtotal);
  const progress = Math.min(100, Math.round((subtotal / freeShipThreshold) * 100));

  return (
    <dialog
      ref={ref}
      aria-labelledby="bag-title"
      onClose={closeCart}
      onClick={(e) => e.target === e.currentTarget && closeCart()}
      className="lock-scroll m-0 ml-auto h-dvh max-h-none w-full max-w-md border-0 bg-cream p-0 text-ink shadow-lift backdrop:bg-ink/45 backdrop:backdrop-blur-[2px] open:animate-drawer-in"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-line py-2 pl-5 pr-2">
          <h2 id="bag-title" className="font-display text-2xl">
            Your bag{count > 0 ? <span className="text-muted"> · {count}</span> : null}
          </h2>
          <button
            type="button"
            onClick={closeCart}
            aria-label="Close bag"
            className="flex size-11 items-center justify-center text-muted transition-colors hover:text-ink"
          >
            <XIcon size={22} />
          </button>
        </div>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <BagIcon size={40} className="text-line-strong" />
            <p className="font-display text-2xl">Your bag is empty.</p>
            <p className="text-sm text-muted">Start with the pomegranate night cream.</p>
            <Link
              to="/shop"
              onClick={closeCart}
              className="mt-2 inline-flex min-h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
            >
              Shop all products
            </Link>
          </div>
        ) : (
          <>
            <div className="border-b border-line px-5 py-3.5" aria-live="polite">
              <p className="text-sm">
                {remaining > 0 ? (
                  <>
                    Add <span className="font-medium">{formatINR(remaining)}</span> more for free
                    delivery
                  </>
                ) : (
                  <span className="font-medium text-leaf">Free delivery unlocked</span>
                )}
              </p>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-line" aria-hidden>
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-500 ease-[var(--ease-out-quint)]"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            <ul className="flex-1 divide-y divide-line overflow-y-auto px-5">
              {lines.map((line) => {
                const max = lineLimit(line);
                return (
                  <li key={line.key} className="flex gap-4 py-5">
                    <Link
                      to={`/products/${line.slug}`}
                      onClick={closeCart}
                      className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-cream-dark"
                    >
                      <img
                        src={line.image}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex justify-between gap-2">
                        <p className="text-sm font-medium leading-snug">{line.name}</p>
                        <button
                          type="button"
                          onClick={() => removeItem(line.key)}
                          aria-label={`Remove ${line.name}`}
                          className="-mr-3 -mt-3 flex size-11 shrink-0 items-center justify-center text-muted transition-colors hover:text-primary"
                        >
                          <XIcon size={16} />
                        </button>
                      </div>
                      {line.variantLabel ? (
                        <p className="text-xs text-muted">{line.variantLabel}</p>
                      ) : null}
                      <div className="mt-auto flex items-center justify-between pt-2">
                        <div
                          role="group"
                          aria-label={`Quantity of ${line.name}`}
                          className="flex items-center rounded-full border border-line-strong/50"
                        >
                          <button
                            type="button"
                            onClick={() => updateQty(line.key, line.qty - 1)}
                            aria-label={line.qty === 1 ? `Remove ${line.name}` : "Decrease quantity"}
                            className="flex size-11 items-center justify-center text-ink"
                          >
                            <MinusIcon size={15} />
                          </button>
                          <span className="w-6 text-center text-sm tabular-nums">{line.qty}</span>
                          <button
                            type="button"
                            onClick={() => updateQty(line.key, line.qty + 1)}
                            disabled={line.qty >= max}
                            aria-label="Increase quantity"
                            className="flex size-11 items-center justify-center text-ink disabled:opacity-35"
                          >
                            <PlusIcon size={15} />
                          </button>
                        </div>
                        <span className="text-sm font-semibold tabular-nums">
                          {formatINR(line.price * line.qty)}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-line px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
              <div className="flex items-center justify-between">
                <span className="text-muted">Subtotal</span>
                <span className="text-lg font-semibold tabular-nums">{formatINR(subtotal)}</span>
              </div>
              <p className="mt-1 text-xs text-muted">
                Inclusive of taxes. Delivery calculated at checkout.
              </p>
              <Link
                to="/checkout"
                onClick={closeCart}
                className="mt-4 flex min-h-12 w-full items-center justify-center rounded-full bg-primary px-6 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
              >
                Checkout · Cash on Delivery available
              </Link>
              <Link
                to="/cart"
                onClick={closeCart}
                className="mt-1 flex min-h-11 w-full items-center justify-center text-sm text-muted transition-colors hover:text-ink"
              >
                View full bag
              </Link>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
