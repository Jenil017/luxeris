import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/lib/types";
import { CATEGORIES } from "@/lib/products";
import Price from "./price";
import Stars from "./stars";
import AddToCartButton from "./add-to-cart-button";
import { ArrowRightIcon } from "./icons";

export default function ProductCard({ product }: { product: Product }) {
  const category = CATEGORIES[product.category];
  const href = `/products/${product.slug}`;
  const hasVariants = !!product.variants?.length;

  return (
    <article className="group flex flex-col">
      <Link
        href={href}
        className="relative block aspect-square overflow-hidden rounded-card bg-cream-dark"
      >
        <Image
          src={product.image}
          alt={product.name}
          fill
          sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 22vw"
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        />
        {product.badges?.[0] ? (
          <span className="absolute left-3 top-3 rounded-full bg-cream/90 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-berry backdrop-blur">
            {product.badges[0]}
          </span>
        ) : null}
      </Link>

      <div className="mt-4 flex flex-1 flex-col">
        <div className="flex items-center justify-between gap-2">
          <span className="eyebrow text-muted">{category.name}</span>
          <Stars rating={product.rating} size={13} showNumber={false} />
        </div>

        <h3 className="mt-1.5 font-display text-lg leading-snug">
          <Link href={href} className="transition-colors hover:text-primary">
            {product.name}
          </Link>
        </h3>
        <p className="mt-1 line-clamp-2 text-sm text-muted">{product.tagline}</p>

        <div className="mt-auto pt-3.5">
          <Price price={product.price} mrp={product.mrp} size="sm" />
          <div className="mt-3">
            {hasVariants ? (
              <Link
                href={href}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-primary px-5 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary hover:text-cream"
              >
                Choose options <ArrowRightIcon size={16} />
              </Link>
            ) : (
              <AddToCartButton product={product} full />
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
