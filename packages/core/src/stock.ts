// Stock moves. Like auditStatement(), these return UNEXECUTED updates so they
// ride in the same db.batch() as the order write they belong to — an order and
// its stock change commit together or not at all.
// Stock is tracked per product (variants share it); order lines carry the slug.
import { eq, sql } from "drizzle-orm";
import { db } from "./db";
import { products } from "./db/schema";

interface Line {
  slug: string;
  qty: number;
}

/** Qty per slug: two variants of one product in the cart draw on the same stock. */
export function qtyBySlug(lines: Line[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of lines) m.set(l.slug, (m.get(l.slug) ?? 0) + l.qty);
  return m;
}

const move = (lines: Line[], sign: 1 | -1) =>
  [...qtyBySlug(lines)].map(([slug, qty]) =>
    db
      .update(products)
      // ponytail: checked against stock at pricing time, clamped here; a race
      // between two last-unit orders floors at 0 instead of going negative.
      .set({ stock: sql`max(${products.stock} + ${sign * qty}, 0)` })
      .where(eq(products.slug, slug)),
  );

/** Order placed: take its items out of stock. */
export const takeStock = (lines: Line[]) => move(lines, -1);
/** Order cancelled: put its items back. */
export const returnStock = (lines: Line[]) => move(lines, 1);
