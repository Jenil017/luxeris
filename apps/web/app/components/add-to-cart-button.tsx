import { useCallback, useEffect, useRef, useState } from "react";
import { useCart } from "./cart-context";
import { BagIcon, CheckIcon } from "@lux/ui/icons";
import type { Product, ProductVariant } from "@lux/core/types";

export default function AddToCartButton({
  product,
  variant,
  qty = 1,
  label = "Add to bag",
  full = false,
  compact = false,
}: {
  product: Product;
  variant?: ProductVariant;
  qty?: number;
  label?: string;
  full?: boolean;
  compact?: boolean;
}) {
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const onClick = useCallback(() => {
    addItem(product, variant, qty);
    setAdded(true);
    if (timer.current) clearTimeout(timer.current);
    // Brief confirmation, then revert (e-commerce: snappy 200ms feedback).
    timer.current = setTimeout(() => setAdded(false), 1400);
  }, [addItem, product, variant, qty]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Add ${product.name} to bag`}
      className={[
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-full text-sm font-medium",
        "transition-[background-color,transform] duration-300 ease-[var(--ease-out-quint)] active:scale-[0.97]",
        compact ? "px-4" : "px-6",
        full ? "w-full" : "",
        added
          ? "bg-leaf text-cream"
          : "bg-primary text-cream hover:bg-primary-dark",
      ].join(" ")}
    >
      {added ? (
        <>
          <CheckIcon size={18} className="animate-pop" /> Added to bag
        </>
      ) : (
        <>
          <BagIcon size={18} /> {label}
        </>
      )}
      <span className="sr-only" aria-live="polite">
        {added ? `${product.name} added to bag` : ""}
      </span>
    </button>
  );
}
