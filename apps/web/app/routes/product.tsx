import { data, Link } from "react-router";
import type { Route } from "./+types/product";
import { getByCategory, getProduct } from "@lux/core/catalog";
import { CATEGORIES } from "@lux/core/products";
import { getReviews } from "@lux/core/reviews";
import { CATEGORY_FAQS } from "@lux/core/faqs";
import { SITE } from "@lux/core/site";
import { breadcrumbLd, faqLd, productLd } from "~/lib/seo";
import { pageMeta } from "~/lib/meta";
import Stars from "~/components/stars";
import ProductBuyBox from "~/components/product-buy-box";
import ProductCard from "~/components/product-card";
import ProductGallery from "~/components/product-gallery";
import Reviews from "~/components/reviews";
import FaqList from "~/components/faq";
import JsonLd from "~/components/json-ld";
import { CheckIcon } from "~/components/icons";

export async function loader({ params }: Route.LoaderArgs) {
  const product = await getProduct(params.slug);
  if (!product) throw data(null, { status: 404 });

  const category = CATEGORIES[product.category];
  const related = (await getByCategory(product.category))
    .filter((p) => p.slug !== product.slug)
    .slice(0, 4);
  const reviews = getReviews(product.slug);
  const faqs = CATEGORY_FAQS[product.category] ?? [];

  return { product, category, related, reviews, faqs };
}

export const meta: Route.MetaFunction = (args) => {
  // loaderData is typed by typegen via Route.MetaArgs, cast to keep this file self-contained.
  const loaderData = args.loaderData as Awaited<ReturnType<typeof loader>> | undefined;
  if (!loaderData) return [{ title: "Product not found · Luxeris" }];
  const { product } = loaderData;
  const url = `/products/${product.slug}`;
  const images: string[] = product.gallery?.length ? product.gallery : [product.image];
  const inStock = (product.stock ?? 1) > 0;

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
      content: inStock ? "in stock" : "out of stock",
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
  const { product, category, related, reviews, faqs } = loaderData;

  const breadcrumb = breadcrumbLd([
    { name: "Home", url: "/" },
    { name: "Shop", url: "/shop" },
    { name: category.name, url: `/shop?category=${product.category}` },
    { name: product.name, url: `/products/${product.slug}` },
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <JsonLd data={productLd(product)} />
      <JsonLd data={breadcrumb} />
      {faqs.length ? <JsonLd data={faqLd(faqs)} /> : null}
      {/* Breadcrumb */}
      <nav className="flex flex-wrap items-center text-xs text-muted">
        <Link to="/" className="py-1 hover:text-primary">
          Home
        </Link>
        <span className="mx-2">/</span>
        <Link to="/shop" className="py-1 hover:text-primary">
          Shop
        </Link>
        <span className="mx-2">/</span>
        <Link
          to={`/shop?category=${product.category}`}
          className="py-1 hover:text-primary"
        >
          {category.name}
        </Link>
      </nav>

      <div className="mt-6 grid gap-10 lg:grid-cols-2">
        {/* Gallery */}
        <ProductGallery
          images={product.gallery?.length ? product.gallery : [product.image]}
          alt={product.name}
          badge={product.badges?.[0]}
        />

        {/* Info */}
        <div>
          <Link
            to={`/shop?category=${product.category}`}
            className="eyebrow inline-block py-1.5 text-primary hover:underline"
          >
            {category.name}
          </Link>
          <h1 className="mt-2 font-display text-4xl leading-tight sm:text-5xl">
            {product.name}
          </h1>
          <p className="mt-3 text-lg text-muted">{product.tagline}</p>
          <div className="mt-4">
            <Stars rating={product.rating} count={product.reviewCount} />
          </div>

          <ProductBuyBox product={product} />

          <div className="mt-6 border-t border-line pt-6">
            <p className="text-sm leading-relaxed text-ink">
              {product.shortDescription}
            </p>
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

      {/* Details */}
      <div className="mt-16 grid gap-10 border-t border-line pt-12 md:grid-cols-2 lg:grid-cols-3">
        <div className="md:col-span-2 lg:col-span-1">
          <h2 className="font-display text-2xl">Description</h2>
          <div className="mt-4 space-y-4 text-sm leading-relaxed text-muted">
            {product.description.map((para, i) => (
              <p key={i}>{para}</p>
            ))}
          </div>
        </div>

        {product.howToUse?.length ? (
          <div>
            <h2 className="font-display text-2xl">How to use</h2>
            <ol className="mt-4 space-y-3 text-sm text-muted">
              {product.howToUse.map((step, i) => (
                <li key={i} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sage text-xs font-semibold text-primary">
                    {i + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        {product.ingredients ? (
          <div>
            <h2 className="font-display text-2xl">Ingredients</h2>
            <p className="mt-4 text-sm leading-relaxed text-muted">
              {product.ingredients}
            </p>
          </div>
        ) : null}
      </div>

      {/* Product FAQ */}
      <section className="mt-16 border-t border-line pt-12">
        <h2 className="font-display text-3xl">Questions, answered</h2>
        <div className="mt-6 max-w-3xl">
          <FaqList items={faqs} />
        </div>
      </section>

      {/* Reviews */}
      <Reviews
        rating={product.rating}
        count={product.reviewCount}
        reviews={reviews}
      />

      {/* Related */}
      {related.length > 0 ? (
        <section className="mt-20 border-t border-line pt-12">
          <h2 className="font-display text-3xl">You may also like</h2>
          <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.slug} product={p} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
