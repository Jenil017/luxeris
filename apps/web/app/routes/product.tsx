import { data, Link } from "react-router";
import { track } from "~/lib/track";
import { useEffect } from "react";
import type { Route } from "./+types/product";
import { getByCategory, getProduct } from "@lux/core/catalog";
import { getCategories } from "@lux/core/settings";
import { getReviews, summarize } from "@lux/core/reviews";
import { CATEGORY_FAQS } from "@lux/core/faqs";
import { SITE } from "@lux/core/site";
import { useStore } from "~/lib/store";
import { breadcrumbLd, faqLd, productLd } from "~/lib/seo";
import { pageMeta } from "~/lib/meta";
import Stars from "~/components/stars";
import ProductBuyBox from "~/components/product-buy-box";
import ProductCard from "~/components/product-card";
import ProductGallery from "~/components/product-gallery";
import Reviews from "~/components/reviews";
import FaqList from "~/components/faq";
import JsonLd from "~/components/json-ld";
import { CheckIcon } from "@lux/ui/icons";

export async function loader({ params }: Route.LoaderArgs) {
  const product = await getProduct(params.slug);
  if (!product) throw data(null, { status: 404 });

  const category = (await getCategories()).find((c) => c.id === product.category) ?? { id: product.category, name: "Shop", blurb: "" };
  const related = (await getByCategory(product.category))
    .filter((p) => p.slug !== product.slug)
    .slice(0, 4);
  const reviews = getReviews(product.slug);
  const summary = summarize(reviews);
  const faqs = CATEGORY_FAQS[product.category] ?? [];

  return { product, category, related, reviews, summary, faqs };
}

export const meta: Route.MetaFunction = (args) => {
  // loaderData is typed by typegen via Route.MetaArgs, cast to keep this file self-contained.
  const loaderData = args.loaderData as Awaited<ReturnType<typeof loader>> | undefined;
  if (!loaderData) return [{ title: "Product not found · Luxeris" }];
  const { product } = loaderData;
  const url = `/products/${product.slug}`;
  const images: string[] = product.gallery?.length ? product.gallery : [product.image];

  return [
    ...pageMeta({
      title: product.name,
      description: product.shortDescription,
      path: url,
      type: "product",
      image: images[0],
    }),
    // Product-specific OG tags for shopping integrations
    { property: "product:price:amount", content: String(product.price) },
    { property: "product:price:currency", content: "INR" },
    {
      property: "product:availability",
      content: (product.stock ?? 1) > 0 ? "in stock" : "backorder",
    },
    // Extra OG image entries for multi-image galleries
    ...images
      .slice(1)
      .map((src: string) => ({
        property: "og:image",
        content: new URL(src, SITE.url).toString(),
      })),
  ];
};

export default function ProductPage({ loaderData }: Route.ComponentProps) {
  const { product, category, related, reviews, summary, faqs } = loaderData;
  const store = useStore();
  useEffect(() => track({ name: "product_view", slug: product.slug }), [product.slug]);

  const breadcrumb = breadcrumbLd([
    { name: "Home", url: "/" },
    { name: "Shop", url: "/shop" },
    { name: category.name, url: `/shop?category=${product.category}` },
    { name: product.name, url: `/products/${product.slug}` },
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-8 pt-4 sm:px-6 sm:pt-6">
      <JsonLd data={productLd(product, summary, store, category.name)} />
      <JsonLd data={breadcrumb} />
      {faqs.length ? <JsonLd data={faqLd(faqs)} /> : null}

      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <ol className="flex flex-wrap items-center">
          <li>
            <Link to="/shop" viewTransition className="inline-flex min-h-11 items-center hover:text-primary">
              Shop
            </Link>
          </li>
          <li aria-hidden className="mx-2">
            /
          </li>
          <li>
            <Link
              to={`/shop?category=${product.category}`}
              viewTransition
              className="inline-flex min-h-11 items-center hover:text-primary"
            >
              {category.name}
            </Link>
          </li>
        </ol>
      </nav>

      {/* Phone order: title + price, gallery, options. Desktop: gallery left, info right. */}
      <div className="mt-2 grid gap-x-14 gap-y-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <header className="lg:col-start-2 lg:pt-2">
          <h1 className="text-[clamp(1.75rem,2.4vw+1.1rem,3.25rem)] leading-[1.08]">{product.name}</h1>
          <p className="mt-2 text-muted sm:mt-3 sm:text-lg">{product.tagline}</p>
          {summary ? (
            <a href="#reviews" className="mt-3 inline-flex min-h-11 items-center">
              <Stars rating={summary.average} count={summary.count} />
            </a>
          ) : null}
        </header>

        <div className="lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <ProductGallery
            images={product.gallery?.length ? product.gallery : [product.image]}
            alt={product.name}
            badge={product.badges?.[0]}
          />
        </div>

        <div className="lg:col-start-2">
          <ProductBuyBox product={product} />

          <div className="mt-8 border-t border-line pt-7">
            <p className="max-w-[60ch] leading-relaxed text-ink">{product.shortDescription}</p>
            <ul className="mt-5 space-y-2.5">
              {product.highlights.map((h) => (
                <li key={h} className="flex gap-3 text-sm text-ink">
                  <CheckIcon size={18} className="mt-0.5 shrink-0 text-primary" />
                  {h}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="mt-20 grid gap-12 border-t border-line pt-12 md:grid-cols-2 lg:grid-cols-3">
        <section className="md:col-span-2 lg:col-span-1">
          <h2 className="font-display text-3xl">About it</h2>
          <div className="mt-4 max-w-[65ch] space-y-4 leading-relaxed text-muted">
            {product.description.map((para, i) => (
              <p key={i}>{para}</p>
            ))}
          </div>
        </section>

        {product.howToUse?.length ? (
          <section>
            <h2 className="font-display text-3xl">How to use</h2>
            <ol className="mt-4 space-y-3 text-muted">
              {product.howToUse.map((step, i) => (
                <li key={i} className="flex gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-sage text-xs font-semibold tabular-nums text-primary">
                    {i + 1}
                  </span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {product.ingredients ? (
          <section>
            <h2 className="font-display text-3xl">Full ingredients</h2>
            <p className="mt-4 text-sm leading-relaxed text-muted">{product.ingredients}</p>
          </section>
        ) : null}
      </div>

      {faqs.length ? (
        <section className="mt-20 border-t border-line pt-12">
          <h2 className="text-section">Questions, answered</h2>
          <div className="mt-8 max-w-3xl">
            <FaqList items={faqs} />
          </div>
        </section>
      ) : null}

      <Reviews productName={product.name} summary={summary} reviews={reviews} />

      {related.length > 0 ? (
        <section className="mt-20 border-t border-line pt-12">
          <h2 className="text-section">More from {category.name.toLowerCase()}</h2>
          <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-12 sm:gap-x-6 md:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.slug} product={p} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
