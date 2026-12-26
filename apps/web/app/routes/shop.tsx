import { Link } from "react-router";
import type { Route } from "./+types/shop";
import { getAllProducts } from "@lux/core/catalog";
import { CATEGORIES } from "@lux/core/products";
import { breadcrumbLd, itemListLd } from "~/lib/seo";
import { pageMeta } from "~/lib/meta";
import ProductCard from "~/components/product-card";
import JsonLd from "~/components/json-ld";
import type { CategoryId } from "@lux/core/types";

const CATEGORY_IDS = Object.keys(CATEGORIES) as CategoryId[];

function resolveCategory(value?: string | null): CategoryId | undefined {
  return CATEGORY_IDS.includes(value as CategoryId)
    ? (value as CategoryId)
    : undefined;
}

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const categoryParam = url.searchParams.get("category");
  const qParam = url.searchParams.get("q");

  const activeCategory = resolveCategory(categoryParam);
  const query = (qParam ?? "").trim().slice(0, 80).toLowerCase();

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
    ? `Results for "${qParam?.trim()}"`
    : activeCategory
      ? CATEGORIES[activeCategory].name
      : "All products";

  const crumbs = [
    { name: "Home", url: "/" },
    { name: "Shop", url: "/shop" },
    ...(activeCategory
      ? [
          {
            name: CATEGORIES[activeCategory].name,
            url: `/shop?category=${activeCategory}`,
          },
        ]
      : []),
  ];

  return { products, heading, activeCategory, crumbs, query, qParam };
}

export const meta: Route.MetaFunction = (args) => {
  // loaderData is typed by typegen; cast to keep this file self-contained.
  const data = args.loaderData as Awaited<ReturnType<typeof loader>> | undefined;
  if (!data) return pageMeta({ title: "Shop All Products", path: "/shop" });
  const { activeCategory, query } = data;

  // Search-result pages add no indexable value — noindex but let crawlers follow.
  if (query) {
    return pageMeta({ title: "Search", noindex: true });
  }

  if (activeCategory) {
    const c = CATEGORIES[activeCategory];
    return pageMeta({
      title: `${c.name} — Shop ${c.name} Online in India`,
      description: `${c.blurb} Shop Luxeris ${c.name.toLowerCase()} online — free shipping over ₹600, Cash on Delivery across India.`,
      path: `/shop?category=${activeCategory}`,
    });
  }

  return pageMeta({
    title: "Shop All Products",
    description:
      "Shop all Luxeris skincare, haircare, home care and wellness: pomegranate night creams, rosemary shampoo and more. Shipped across India with COD.",
    path: "/shop",
  });
};

function Chip({
  to,
  active,
  children,
}: {
  to: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      to={to}
      viewTransition
      preventScrollReset
      aria-current={active ? "page" : undefined}
      className={`flex min-h-11 shrink-0 items-center rounded-full border px-5 text-sm transition-colors ${
        active
          ? "border-ink bg-ink text-cream"
          : "border-line-strong/50 text-ink hover:border-ink"
      }`}
    >
      {children}
    </Link>
  );
}

export default function ShopPage({ loaderData }: Route.ComponentProps) {
  const { products, heading, activeCategory, crumbs, query, qParam } = loaderData;
  const blurb = activeCategory && !query ? CATEGORIES[activeCategory].blurb : null;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-8 pt-8 sm:px-6 sm:pt-12">
      {/* Search-result pages are noindex, so only emit listing schema otherwise. */}
      {!query ? (
        <>
          <JsonLd data={breadcrumbLd(crumbs)} />
          <JsonLd data={itemListLd(products, heading)} />
        </>
      ) : null}

      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-section">{heading}</h1>
          {blurb ? <p className="mt-2 max-w-xl text-muted">{blurb}</p> : null}
        </div>
        <p className="text-sm tabular-nums text-muted">
          {products.length} {products.length === 1 ? "product" : "products"}
        </p>
      </header>

      <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <nav aria-label="Categories" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
          <Chip to={query ? `/shop?q=${encodeURIComponent(query)}` : "/shop"} active={!activeCategory}>
            All
          </Chip>
          {CATEGORY_IDS.map((id) => (
            <Chip key={id} to={`/shop?category=${id}`} active={activeCategory === id}>
              {CATEGORIES[id].name}
            </Chip>
          ))}
        </nav>

        <form method="get" role="search" className="relative w-full md:w-72">
          {activeCategory ? <input type="hidden" name="category" value={activeCategory} /> : null}
          <label htmlFor="shop-search" className="sr-only">
            Search products
          </label>
          <input
            id="shop-search"
            type="search"
            name="q"
            defaultValue={qParam ?? ""}
            maxLength={80}
            placeholder="Search products"
            className="min-h-11 w-full rounded-full border bg-cream px-5 text-base outline-none transition-colors placeholder:text-muted focus:border-ink sm:text-sm"
          />
        </form>
      </div>

      {products.length > 0 ? (
        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-12 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.slug} product={product} />
          ))}
        </div>
      ) : (
        <div className="mt-20 text-center">
          <p className="text-muted">
            {query ? `Nothing matches "${qParam?.trim()}".` : "Nothing in this category yet."}
          </p>
          <Link
            to="/shop"
            className="mt-5 inline-flex min-h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
          >
            {query ? "Clear search" : "See all products"}
          </Link>
        </div>
      )}
    </div>
  );
}
