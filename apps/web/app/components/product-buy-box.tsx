import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useCart } from "./cart-context";
import AddToCartButton from "./add-to-cart-button";
import Price from "./price";
import { formatINR } from "@lux/core/format";
import { FREE_SHIP_THRESHOLD, SHIPPING_FEE } from "@lux/core/shipping";
import { MinusIcon, PlusIcon, TruckIcon, ShieldIcon, CheckIcon } from "@lux/ui/icons";
import type { Product } from "@lux/core/types";

const LOW_STOCK = 10;

export default function ProductBuyBox({ product }: { product: Product }) {
  const navigate = useNavigate();
  const { addItem, closeCart } = useCart();
  const [variantId, setVariantId] = useState(product.variants?.[0]?.id);
  const [qty, setQty] = useState(1);
  const actionsRef = useRef<HTMLDivElement>(null);
  const showBar = useStickyBar(actionsRef);

  const variant = useMemo(
    () => product.variants?.find((v) => v.id === variantId),
    [product.variants, variantId],
  );
  const price = variant?.price ?? product.price;
  const mrp = variant?.mrp ?? product.mrp;

  const stock = product.stock;
  const soldOut = stock === 0;
  const lowStock = typeof stock === "number" && stock > 0 && stock <= LOW_STOCK;
  const maxQty = typeof stock === "number" && stock > 0 ? stock : 99;

  function buyNow() {
    addItem(product, variant, qty);
    closeCart();
    navigate("/checkout");
  }

  return (
    <div>
      <Price price={price} mrp={mrp} size="lg" />
      <p className="mt-1 text-xs text-muted">Inclusive of all taxes</p>

      <p className="mt-4 flex items-center gap-2 text-sm font-medium">
        {soldOut ? (
          <span className="text-berry">Sold out for now</span>
        ) : lowStock ? (
          <>
            <span className="size-2 rounded-full bg-berry" aria-hidden />
            <span className="text-berry">Only {stock} left</span>
          </>
        ) : (
          <>
            <span className="size-2 rounded-full bg-leaf" aria-hidden />
            <span className="text-leaf">In stock, ready to ship</span>
          </>
        )}
      </p>

      {product.variants?.length ? (
        <fieldset className="mt-7">
          <legend className="text-sm font-medium">Size</legend>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {product.variants.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setVariantId(v.id)}
                aria-pressed={variantId === v.id}
                className={`min-h-11 rounded-full border px-5 text-sm transition-colors ${
                  variantId === v.id
                    ? "border-ink bg-ink text-cream"
                    : "border-line-strong/60 text-ink hover:border-ink"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div className="mt-7 flex items-center gap-4">
        <span id="qty-label" className="text-sm font-medium">
          Quantity
        </span>
        <div role="group" aria-labelledby="qty-label" className="flex items-center rounded-full border border-line-strong/60">
          <button
            type="button"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            disabled={qty <= 1}
            aria-label="Decrease quantity"
            className="flex size-11 items-center justify-center text-ink transition-opacity disabled:opacity-35"
          >
            <MinusIcon size={16} />
          </button>
          <span className="w-8 text-center text-sm tabular-nums" aria-live="polite">
            {qty}
          </span>
          <button
            type="button"
            onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
            disabled={qty >= maxQty}
            aria-label="Increase quantity"
            className="flex size-11 items-center justify-center text-ink transition-opacity disabled:opacity-35"
          >
            <PlusIcon size={16} />
          </button>
        </div>
      </div>

      <div ref={actionsRef} className="mt-7">
        {soldOut ? (
          <span className="flex min-h-12 w-full items-center justify-center rounded-full bg-cream-dark text-sm font-medium text-muted">
            Sold out for now
          </span>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <AddToCartButton product={product} variant={variant} qty={qty} full />
            <button
              type="button"
              onClick={buyNow}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-ink px-6 text-sm font-medium text-ink transition-colors duration-300 hover:bg-ink hover:text-cream active:scale-[0.97]"
            >
              Buy now
            </button>
          </div>
        )}
      </div>

      <ul className="mt-7 divide-y divide-line rounded-card border border-line text-sm">
        <li className="flex gap-3 p-4">
          <TruckIcon size={20} className="mt-0.5 shrink-0 text-primary" />
          <span>
            <span className="font-medium">Delivered in 3–7 business days</span> across India.
            Free over {formatINR(FREE_SHIP_THRESHOLD)}, {formatINR(SHIPPING_FEE)} below.
          </span>
        </li>
        <li className="flex gap-3 p-4">
          <CheckIcon size={20} className="mt-0.5 shrink-0 text-primary" />
          <span>
            <span className="font-medium">Cash on Delivery</span> or pay online with UPI, cards
            or net banking.
          </span>
        </li>
        <li className="flex gap-3 p-4">
          <ShieldIcon size={20} className="mt-0.5 shrink-0 text-primary" />
          <span>
            <span className="font-medium">7-day returns</span> on unopened packs. Arrived
            damaged? Message us within 48 hours.
          </span>
        </li>
      </ul>

      {/* Phone: price + Add within thumb reach whenever the main buttons are off screen. */}
      {!soldOut ? (
        <div
          aria-hidden={!showBar}
          inert={!showBar}
          className={`fixed inset-x-0 bottom-0 z-[var(--z-sticky)] border-t border-line bg-cream/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md transition-transform duration-500 ease-[var(--ease-out-expo)] lg:hidden ${
            showBar ? "translate-y-0" : "translate-y-full"
          }`}
        >
          <div className="mx-auto flex max-w-xl items-center gap-4">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{variant?.label ?? product.name}</p>
              <p className="text-sm tabular-nums text-muted">{formatINR(price * qty)}</p>
            </div>
            <div className="w-44 shrink-0">
              <AddToCartButton product={product} variant={variant} qty={qty} full />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Phone sticky bar: visible whenever the real buttons are off screen (above
 * or below), so price + Add are reachable from the first screen; hidden while
 * the buttons or the footer are in view.
 */
function useStickyBar(ref: React.RefObject<HTMLElement | null>) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    const footer = document.querySelector("footer");
    if (!el) return;
    let actionsIn = true;
    let footerIn = false;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === el) actionsIn = e.isIntersecting;
        else footerIn = e.isIntersecting;
      }
      setShow(!actionsIn && !footerIn);
    });
    io.observe(el);
    if (footer) io.observe(footer);
    return () => io.disconnect();
  }, [ref]);
  return show;
}
