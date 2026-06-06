"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCart } from "./cart-context";
import { BagIcon, CheckIcon } from "./icons";
import type { Product, ProductVariant } from "@/lib/types";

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
        "inline-flex items-center justify-center gap-2 rounded-full font-medium",
        "transition-all duration-200 ease-out active:scale-95",
        compact ? "px-4 py-2 text-sm" : "px-6 py-3 text-sm",
        full ? "w-full" : "",
        added
          ? "bg-leaf text-cream"
          : "bg-primary text-cream hover:bg-primary-dark shadow-soft",
      ].join(" ")}
    >
      {added ? (
        <>
          <CheckIcon size={18} /> Added
        </>
      ) : (
        <>
          <BagIcon size={18} /> {label}
        </>
      )}
    </button>
  );
}
