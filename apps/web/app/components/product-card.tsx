import { Link } from "react-router";
import { responsive } from "~/lib/image";
import type { Product } from "@lux/core/types";
import { getReviews, summarize } from "@lux/core/reviews";
import Price from "./price";
import Stars from "./stars";
import AddToCartButton from "./add-to-cart-button";

export default function ProductCard({ product }: { product: Product }) {
  const href = `/products/${product.slug}`;
  const hasVariants = !!product.variants?.length;
  const soldOut = product.stock === 0;
  const second = product.gallery?.[1];
  const reviews = summarize(getReviews(product.slug));

  return (
    <article className="group flex w-full min-w-0 flex-col">
      <Link
        to={href}
        viewTransition
        className="relative block aspect-square overflow-hidden rounded-card bg-cream-dark"
      >
        <img
          src={product.image}
          {...responsive(product.image, "(min-width: 1024px) 22vw, (min-width: 640px) 30vw, 50vw")}
          alt={product.name}
          width={800}
          height={800}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover transition-[transform,opacity] duration-700 ease-[var(--ease-out-quint)] [@media(hover:hover)]:group-hover:scale-[1.04]"
        />
        {second ? (
          <img
            src={second}
            {...responsive(second, "(min-width: 1024px) 22vw, (min-width: 640px) 30vw, 50vw")}
            alt=""
            aria-hidden
            loading="lazy"
            decoding="async"
            className="absolute inset-0 hidden h-full w-full object-cover opacity-0 transition-opacity duration-500 [@media(hover:hover)]:block [@media(hover:hover)]:group-hover:opacity-100"
          />
        ) : null}
        {soldOut ? (
          <span className="absolute left-3 top-3 rounded-full bg-ink px-3 py-1 text-xs font-medium text-cream">
            Sold out
          </span>
        ) : product.badges?.[0] ? (
          <span className="absolute left-3 top-3 rounded-full bg-cream px-3 py-1 text-xs font-medium text-ink">
            {product.badges[0]}
          </span>
        ) : null}
      </Link>

      <div className="mt-4 flex flex-1 flex-col">
        <h3 className="font-sans text-base font-medium leading-snug tracking-normal">
          <Link to={href} viewTransition className="transition-colors hover:text-primary">
            {product.name}
          </Link>
        </h3>
        <p className="mt-1 text-sm text-muted">{product.tagline}</p>
        {reviews ? (
          <div className="mt-2">
            <Stars rating={reviews.average} count={reviews.count} size={13} />
          </div>
        ) : null}

        <div className="mt-auto pt-4">
          <Price price={product.price} mrp={product.mrp} size="sm" />
          <div className="mt-3">
            {soldOut ? (
              <span className="flex min-h-11 w-full items-center justify-center rounded-full border border-line text-sm text-muted">
                Sold out
              </span>
            ) : hasVariants ? (
              <Link
                to={href}
                viewTransition
                className="flex min-h-11 w-full items-center justify-center rounded-full border border-ink/20 px-4 text-sm font-medium text-ink transition-colors hover:border-primary hover:text-primary"
              >
                Choose size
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
