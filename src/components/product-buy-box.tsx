"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "./cart-context";
import AddToCartButton from "./add-to-cart-button";
import Price from "./price";
import { MinusIcon, PlusIcon } from "./icons";
import type { Product } from "@/lib/types";

export default function ProductBuyBox({ product }: { product: Product }) {
  const router = useRouter();
  const { addItem, closeCart } = useCart();
  const [variantId, setVariantId] = useState(product.variants?.[0]?.id);
  const [qty, setQty] = useState(1);

  const variant = useMemo(
    () => product.variants?.find((v) => v.id === variantId),
    [product.variants, variantId],
  );
  const price = variant?.price ?? product.price;
  const mrp = variant?.mrp ?? product.mrp;

  const stock = product.stock;
  const soldOut = stock === 0;
  const lowStock = typeof stock === "number" && stock > 0 && stock <= 10;

  function buyNow() {
    addItem(product, variant, qty);
    closeCart();
    router.push("/checkout");
  }

  return (
    <div>
      <Price price={price} mrp={mrp} size="lg" className="mt-5" />
      <p className="mt-1 text-xs text-muted">Inclusive of all taxes</p>

      {/* Stock status */}
      <p className="mt-3 text-sm font-medium">
        {soldOut ? (
          <span className="text-berry">Out of stock</span>
        ) : lowStock ? (
          <span className="text-berry">Only {stock} left — selling fast</span>
        ) : (
          <span className="text-leaf">In stock</span>
        )}
      </p>

      {product.variants?.length ? (
        <div className="mt-6">
          <p className="text-sm font-medium">Size / Pack</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {product.variants.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setVariantId(v.id)}
                aria-pressed={variantId === v.id}
                className={`rounded-full border px-4 py-2 text-sm transition-colors ${
                  variantId === v.id
                    ? "border-primary bg-primary text-cream"
                    : "border-line bg-cream text-ink hover:border-primary"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-6 flex items-center gap-4">
        <p className="text-sm font-medium">Quantity</p>
        <div className="flex items-center rounded-full border border-line">
          <button
            type="button"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            aria-label="Decrease quantity"
            className="p-2.5 text-muted transition-colors hover:text-ink"
          >
            <MinusIcon size={16} />
          </button>
          <span className="w-8 text-center text-sm">{qty}</span>
          <button
            type="button"
            onClick={() => setQty((q) => q + 1)}
            aria-label="Increase quantity"
            className="p-2.5 text-muted transition-colors hover:text-ink"
          >
            <PlusIcon size={16} />
          </button>
        </div>
      </div>

      {soldOut ? (
        <button
          type="button"
          disabled
          className="mt-7 w-full cursor-not-allowed rounded-full bg-line px-6 py-3 text-sm font-medium text-muted"
        >
          Out of stock
        </button>
      ) : (
        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <AddToCartButton product={product} variant={variant} qty={qty} full />
          <button
            type="button"
            onClick={buyNow}
            className="inline-flex w-full items-center justify-center rounded-full border border-primary px-6 py-3 text-sm font-medium text-primary transition-all duration-200 hover:bg-primary hover:text-cream active:scale-95"
          >
            Buy now
          </button>
        </div>
      )}
    </div>
  );
}
