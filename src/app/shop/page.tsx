import type { Metadata } from "next";
import Link from "next/link";
import ProductCard from "@/components/product-card";
import { CATEGORIES } from "@/lib/products";
import { getAllProducts } from "@/lib/catalog";
import type { CategoryId } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shop",
  description: "Shop all products — skincare, haircare and home care.",
};

const CATEGORY_IDS = Object.keys(CATEGORIES) as CategoryId[];

function Chip({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
        active
          ? "border-primary bg-primary text-cream"
          : "border-line bg-cream text-ink hover:border-primary hover:text-primary"
      }`}
    >
      {children}
    </Link>
  );
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const { category, q } = await searchParams;
  const activeCategory = CATEGORY_IDS.includes(category as CategoryId)
    ? (category as CategoryId)
    : undefined;
  const query = (q ?? "").trim().slice(0, 80).toLowerCase();

  const allProducts = await getAllProducts();
  const products = allProducts.filter((p) => {
    if (activeCategory && p.category !== activeCategory) return false;
    if (!query) return true;
    return (
      p.name.toLowerCase().includes(query) ||
      (p.tagline ?? "").toLowerCase().includes(query) ||
      (p.shortDescription ?? "").toLowerCase().includes(query)
    );
  });

  const heading = query
    ? `Results for “${q?.trim()}”`
    : activeCategory
      ? CATEGORIES[activeCategory].name
      : "All Products";

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <header className="border-b border-line pb-8">
        <p className="eyebrow text-muted">Shop</p>
        <h1 className="mt-2 font-display text-4xl sm:text-5xl">{heading}</h1>
        <p className="mt-2 text-sm text-muted">
          {products.length} {products.length === 1 ? "product" : "products"}
        </p>
      </header>

      {/* Search */}
      <form method="get" role="search" className="mt-8 flex gap-2">
        {activeCategory ? (
          <input type="hidden" name="category" value={activeCategory} />
        ) : null}
        <input
          type="search"
          name="q"
          defaultValue={q ?? ""}
          maxLength={80}
          placeholder="Search products…"
          aria-label="Search products"
          className="w-full max-w-sm rounded-full border border-line bg-cream px-4 py-2 text-sm outline-none focus:border-primary"
        />
        <button
          type="submit"
          className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
        >
          Search
        </button>
      </form>

      {/* Filters */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs uppercase tracking-wider text-muted">
          Category
        </span>
        <Chip href={query ? `/shop?q=${encodeURIComponent(query)}` : "/shop"} active={!activeCategory}>
          All
        </Chip>
        {CATEGORY_IDS.map((id) => (
          <Chip
            key={id}
            href={`/shop?category=${id}`}
            active={activeCategory === id}
          >
            {CATEGORIES[id].name}
          </Chip>
        ))}
      </div>

      {/* Grid */}
      {products.length > 0 ? (
        <div className="mt-12 grid grid-cols-2 gap-x-6 gap-y-12 md:grid-cols-3 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.slug} product={product} />
          ))}
        </div>
      ) : (
        <div className="mt-20 text-center">
          <p className="text-muted">
            {query
              ? `No products match “${q?.trim()}”.`
              : "No products match this filter."}
          </p>
          <Link
            href="/shop"
            className="mt-4 inline-block rounded-full bg-primary px-6 py-3 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
          >
            {query ? "Clear search" : "Clear filter"}
          </Link>
        </div>
      )}
    </div>
  );
}
