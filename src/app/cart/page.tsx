"use client";

import Image from "next/image";
import Link from "next/link";
import { useCart } from "@/components/cart-context";
import { formatINR } from "@/lib/format";
import { BagIcon, MinusIcon, PlusIcon, XIcon } from "@/components/icons";

const FREE_SHIP_THRESHOLD = 699;

export default function CartPage() {
  const { lines, subtotal, mrpTotal, hydrated, updateQty, removeItem } =
    useCart();

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="h-8 w-40 animate-pulse rounded bg-cream-dark" />
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center px-4 py-24 text-center sm:px-6">
        <BagIcon size={48} className="text-line" />
        <h1 className="mt-6 font-display text-3xl">Your bag is empty</h1>
        <p className="mt-3 text-muted">
          Explore our pomegranate night creams, rosemary shampoo and home
          essentials.
        </p>
        <Link
          href="/shop"
          className="mt-8 rounded-full bg-primary px-7 py-3.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
        >
          Shop the collection
        </Link>
      </div>
    );
  }

  const savings = mrpTotal - subtotal;
  const shipping = subtotal >= FREE_SHIP_THRESHOLD ? 0 : 49;
  const total = subtotal + shipping;

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-4xl sm:text-5xl">Your Bag</h1>

      <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_360px]">
        {/* Items */}
        <ul className="divide-y divide-line border-y border-line">
          {lines.map((line) => (
            <li key={line.key} className="flex gap-5 py-6">
              <Link
                href={`/products/${line.slug}`}
                className="relative h-28 w-28 shrink-0 overflow-hidden rounded-lg bg-cream-dark"
              >
                <Image
                  src={line.image}
                  alt={line.name}
                  fill
                  sizes="112px"
                  className="object-cover"
                />
              </Link>
              <div className="flex flex-1 flex-col">
                <div className="flex justify-between gap-3">
                  <div>
                    <Link
                      href={`/products/${line.slug}`}
                      className="font-medium transition-colors hover:text-primary"
                    >
                      {line.name}
                    </Link>
                    {line.variantLabel ? (
                      <p className="mt-0.5 text-sm text-muted">
                        {line.variantLabel}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(line.key)}
                    aria-label={`Remove ${line.name}`}
                    className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center text-muted transition-colors hover:text-primary"
                  >
                    <XIcon size={18} />
                  </button>
                </div>

                <div className="mt-auto flex items-center justify-between pt-4">
                  <div className="flex items-center rounded-full border border-line">
                    <button
                      type="button"
                      onClick={() => updateQty(line.key, line.qty - 1)}
                      aria-label="Decrease quantity"
                      className="p-2 text-muted transition-colors hover:text-ink"
                    >
                      <MinusIcon size={16} />
                    </button>
                    <span className="w-8 text-center text-sm">{line.qty}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(line.key, line.qty + 1)}
                      aria-label="Increase quantity"
                      className="p-2 text-muted transition-colors hover:text-ink"
                    >
                      <PlusIcon size={16} />
                    </button>
                  </div>
                  <span className="font-semibold">
                    {formatINR(line.price * line.qty)}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ul>

        {/* Summary */}
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-card border border-line bg-cream-dark p-6">
            <h2 className="font-display text-2xl">Order summary</h2>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Subtotal</dt>
                <dd>{formatINR(subtotal)}</dd>
              </div>
              {savings > 0 ? (
                <div className="flex justify-between text-leaf">
                  <dt>You save</dt>
                  <dd>−{formatINR(savings)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-muted">Shipping</dt>
                <dd>{shipping === 0 ? "Free" : formatINR(shipping)}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-3 text-base font-semibold">
                <dt>Total</dt>
                <dd>{formatINR(total)}</dd>
              </div>
            </dl>
            <Link
              href="/checkout"
              className="mt-6 flex w-full items-center justify-center rounded-full bg-primary px-6 py-3.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
            >
              Proceed to checkout
            </Link>
            <Link
              href="/shop"
              className="mt-2 flex w-full items-center justify-center py-2 text-sm text-muted transition-colors hover:text-ink"
            >
              Continue shopping
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
