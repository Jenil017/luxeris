import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CATEGORIES } from "@/lib/products";
import { getAllProducts, getByCategory, getProduct } from "@/lib/catalog";
import Stars from "@/components/stars";
import ProductBuyBox from "@/components/product-buy-box";
import ProductCard from "@/components/product-card";
import ProductGallery from "@/components/product-gallery";
import Reviews from "@/components/reviews";
import FaqList from "@/components/faq";
import { getReviews } from "@/lib/reviews";
import { CATEGORY_FAQS } from "@/lib/faqs";
import { SITE } from "@/lib/site";
import { breadcrumbLd, faqLd, productLd } from "@/lib/seo";
import JsonLd from "@/components/json-ld";
import { CheckIcon } from "@/components/icons";

// Catalog changes infrequently — prerender every product at build and refresh
// in the background (ISR) for fast TTFB / better Core Web Vitals. Edits appear
// within the revalidation window; unknown slugs render on demand.
export const revalidate = 600;

export async function generateStaticParams() {
  const products = await getAllProducts();
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: "Product not found" };
  const url = `/products/${product.slug}`;
  const images = product.gallery?.length ? product.gallery : [product.image];
  const inStock = (product.stock ?? 1) > 0;
  return {
    title: product.name,
    description: product.shortDescription,
    alternates: { canonical: url },
    openGraph: {
      title: `${product.name} · ${SITE.name}`,
      description: product.shortDescription,
      url,
      siteName: SITE.name,
      type: "website",
      images: images.map((src) => ({ url: src, alt: product.name })),
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name} · ${SITE.name}`,
      description: product.shortDescription,
      images: [images[0]],
    },
    other: {
      "product:price:amount": String(product.price),
      "product:price:currency": "INR",
      "product:availability": inStock ? "in stock" : "out of stock",
    },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  const category = CATEGORIES[product.category];
  const related = (await getByCategory(product.category))
    .filter((p) => p.slug !== product.slug)
    .slice(0, 4);
  const reviews = getReviews(product.slug);
  const faqs = CATEGORY_FAQS[product.category] ?? [];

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
        <Link href="/" className="py-1 hover:text-primary">
          Home
        </Link>
        <span className="mx-2">/</span>
        <Link href="/shop" className="py-1 hover:text-primary">
          Shop
        </Link>
        <span className="mx-2">/</span>
        <Link
          href={`/shop?category=${product.category}`}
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
            href={`/shop?category=${product.category}`}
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
