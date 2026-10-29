import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "./db";
import {
  products,
  productVariants,
  type ProductRow,
  type ProductVariantRow,
} from "./db/schema";
import type { CategoryId, Product, ProductVariant } from "./types";

// Visible on the storefront: active and not soft-deleted.
const LIVE = and(eq(products.active, true), isNull(products.deletedAt));

function mapProduct(row: ProductRow, variants: ProductVariantRow[]): Product {
  const v: ProductVariant[] = [...variants]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((x) => ({
      id: x.variantKey,
      label: x.label,
      price: x.price,
      mrp: x.mrp,
    }));

  return {
    slug: row.slug,
    name: row.name,
    category: row.category as CategoryId,
    tagline: row.tagline,
    shortDescription: row.shortDescription,
    description: row.description,
    highlights: row.highlights,
    ingredients: row.ingredients ?? undefined,
    howToUse: row.howToUse,
    price: row.price,
    mrp: row.mrp,
    rating: row.rating,
    reviewCount: row.reviewCount,
    stock: row.stock,
    image: row.image,
    gallery: row.gallery,
    badges: row.badges,
    variants: v.length ? v : undefined,
    featured: row.featured,
  };
}

async function withVariants(rows: ProductRow[]): Promise<Product[]> {
  if (!rows.length) return [];
  const allVariants = await db
    .select()
    .from(productVariants)
    .where(inArray(productVariants.productId, rows.map((r) => r.id)));
  return rows.map((r) =>
    mapProduct(
      r,
      allVariants.filter((v) => v.productId === r.id),
    ),
  );
}

export async function getAllProducts(): Promise<Product[]> {
  const rows = await db
    .select()
    .from(products)
    .where(LIVE)
    .orderBy(asc(products.id));
  return withVariants(rows);
}

export async function getProduct(slug: string): Promise<Product | undefined> {
  const [row] = await db
    .select()
    .from(products)
    .where(and(eq(products.slug, slug), LIVE))
    .limit(1);
  if (!row) return undefined;
  const v = await db
    .select()
    .from(productVariants)
    .where(eq(productVariants.productId, row.id));
  return mapProduct(row, v);
}

export async function getByCategory(category: CategoryId): Promise<Product[]> {
  const rows = await db
    .select()
    .from(products)
    .where(and(LIVE, eq(products.category, category)))
    .orderBy(asc(products.id));
  return withVariants(rows);
}

export async function getFeatured(): Promise<Product[]> {
  const rows = await db
    .select()
    .from(products)
    .where(and(LIVE, eq(products.featured, true)))
    .orderBy(asc(products.id));
  return withVariants(rows);
}
