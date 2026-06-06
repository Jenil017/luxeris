import { and, asc, eq } from "drizzle-orm";
import { db } from "./db";
import {
  products,
  productVariants,
  type ProductRow,
  type ProductVariantRow,
} from "./db/schema";
import type { CategoryId, Product, ProductVariant } from "./types";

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
  const allVariants = await db.select().from(productVariants);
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
    .where(eq(products.active, true))
    .orderBy(asc(products.id));
  return withVariants(rows);
}

export async function getProduct(slug: string): Promise<Product | undefined> {
  const [row] = await db
    .select()
    .from(products)
    .where(and(eq(products.slug, slug), eq(products.active, true)))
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
    .where(and(eq(products.active, true), eq(products.category, category)))
    .orderBy(asc(products.id));
  return withVariants(rows);
}

export async function getFeatured(): Promise<Product[]> {
  const rows = await db
    .select()
    .from(products)
    .where(and(eq(products.active, true), eq(products.featured, true)))
    .orderBy(asc(products.id));
  return withVariants(rows);
}
