// Stock moves. Like auditStatement(), these return UNEXECUTED statements so they
// ride in the same db.batch() as the write they belong to: an order and its
// stock change (and the history row) commit together or not at all.
//
// The stock unit is the variant when the line names one, else the product. A
// product with variants keeps `products.stock` = the sum of its variants.
// Stock may go below 0: orders are never refused for stock (D-11).
import { inArray, sql, type SQL } from "drizzle-orm";
import { db } from "./db";
import { orderItems, products, productVariants, stockMovements } from "./db/schema";
import { getStore } from "./settings";
import { sendLowStockEmail } from "./email";

export interface StockLine {
  slug: string;
  variantKey?: string | null;
  qty: number;
}

export type StockReason = "opening" | "order" | "cancel" | "edit" | "return" | "rto" | "restock" | "adjust" | "damage";

export interface StockContext {
  reason: StockReason;
  actor: string;
  /** The order, or an SQL expression for one inserted earlier in the same batch. */
  orderId?: number | SQL | null;
  note?: string | null;
}

/** Columns to select from order_items for restocking an order. */
export const STOCK_LINE = { slug: orderItems.slug, variantKey: orderItems.variantKey, qty: orderItems.qty };

const unitKey = (l: Pick<StockLine, "slug" | "variantKey">) => `${l.slug}\u0000${l.variantKey ?? ""}`;

/** Qty per stock unit, so two lines of the same unit move it once. */
function byUnit(lines: StockLine[]): StockLine[] {
  const m = new Map<string, StockLine>();
  for (const l of lines) {
    const k = unitKey(l);
    const prev = m.get(k);
    m.set(k, { slug: l.slug, variantKey: l.variantKey ?? null, qty: (prev?.qty ?? 0) + l.qty });
  }
  return [...m.values()].filter((l) => l.qty !== 0);
}

// Raw, fully qualified names: inside sql templates Drizzle renders columns bare
// (see AGENTS.md), and products and product_variants both have "stock".
const productIdOf = (slug: string) => sql`(select "products"."id" from "products" where "products"."slug" = ${slug})`;
const variantWhere = (slug: string, key: string) =>
  sql`"product_variants"."product_id" = ${productIdOf(slug)} and "product_variants"."variant_key" = ${key}`;

/** Statements that move each unit by `sign × qty` and record why. */
export function moveStock(lines: StockLine[], sign: 1 | -1, ctx: StockContext) {
  return byUnit(lines).flatMap(({ slug, variantKey, qty }) => {
    const change = sign * qty;
    const movement = (balance: ReturnType<typeof sql>, variantId: ReturnType<typeof sql> | null) =>
      db.insert(stockMovements).values({
        productId: productIdOf(slug),
        variantId,
        change,
        balance,
        reason: ctx.reason,
        orderId: ctx.orderId ?? null,
        note: ctx.note?.slice(0, 300) ?? null,
        actor: ctx.actor,
      });
    if (variantKey) {
      return [
        db
          .update(productVariants)
          .set({ stock: sql`"product_variants"."stock" + ${change}` })
          .where(variantWhere(slug, variantKey)),
        db
          .update(products)
          .set({ stock: sql`(select coalesce(sum("product_variants"."stock"), 0) from "product_variants" where "product_variants"."product_id" = "products"."id")` })
          .where(sql`"products"."slug" = ${slug}`),
        movement(
          sql`(select "product_variants"."stock" from "product_variants" where ${variantWhere(slug, variantKey)})`,
          sql`(select "product_variants"."id" from "product_variants" where ${variantWhere(slug, variantKey)})`,
        ),
      ];
    }
    return [
      db
        .update(products)
        .set({ stock: sql`"products"."stock" + ${change}` })
        .where(sql`"products"."slug" = ${slug}`),
      movement(sql`(select "products"."stock" from "products" where "products"."slug" = ${slug})`, null),
    ];
  });
}

/** Order placed (or items added): take them out of stock. */
export const takeStock = (lines: StockLine[], ctx: Omit<StockContext, "reason">) => moveStock(lines, -1, { ...ctx, reason: "order" });

/** Order cancelled, items removed, parcel returned: put them back. */
export const returnStock = (lines: StockLine[], ctx: StockContext) => moveStock(lines, 1, ctx);

/**
 * After stock went DOWN by these lines: email the admin about every unit that
 * just crossed the low or critical level (once per crossing, not on every
 * order below it). Best effort; never throws.
 */
export async function alertLowStock(lines: StockLine[]): Promise<void> {
  try {
    const units = byUnit(lines).filter((l) => l.qty > 0);
    if (!units.length) return;
    const { lowStockAt, criticalStockAt } = await getStore();
    const slugs = [...new Set(units.map((u) => u.slug))];
    const [prods, vars] = await db.batch([
      db.select({ id: products.id, slug: products.slug, name: products.name, stock: products.stock }).from(products).where(inArray(products.slug, slugs)),
      db
        .select({ productId: productVariants.productId, key: productVariants.variantKey, label: productVariants.label, stock: productVariants.stock })
        .from(productVariants)
        .where(inArray(productVariants.productId, db.select({ id: products.id }).from(products).where(inArray(products.slug, slugs)))),
    ]);
    const crossed: { name: string; stock: number; level: "low" | "critical" }[] = [];
    for (const u of units) {
      const p = prods.find((x) => x.slug === u.slug);
      if (!p) continue;
      const v = u.variantKey ? vars.find((x) => x.productId === p.id && x.key === u.variantKey) : null;
      const now = v ? v.stock : p.stock;
      const before = now + u.qty;
      const level = before > criticalStockAt && now <= criticalStockAt ? "critical" : before > lowStockAt && now <= lowStockAt ? "low" : null;
      if (level) crossed.push({ name: v ? `${p.name} (${v.label})` : p.name, stock: now, level });
    }
    if (crossed.length) await sendLowStockEmail(crossed);
  } catch (err) {
    console.error(JSON.stringify({ msg: "low stock alert failed", error: String(err) }));
  }
}
