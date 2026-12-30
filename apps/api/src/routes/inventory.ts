// Stock per product: the units (product or each size), their history, and
// manual adjustments. Orders move stock in their own routes (stock.ts).
import { Hono } from "hono";
import { z } from "zod";
import { and, asc, desc, eq, lt } from "drizzle-orm";
import { db } from "@lux/core/db";
import { products, productVariants, stockMovements } from "@lux/core/db/schema";
import { auditStatement } from "@lux/core/audit";
import { alertLowStock, moveStock } from "@lux/core/stock";
import { actorMeta, fieldErrors, intParam, readJson, requireRole, type AppEnv } from "../lib";

const PAGE_SIZE = 30;

const adjustSchema = z
  .object({
    variantId: z.number().int().positive().nullable(),
    change: z.number().int("Whole units only").min(-100_000).max(100_000).refine((n) => n !== 0, "Enter how many units"),
    reason: z.enum(["restock", "adjust", "damage"]),
    note: z.string().trim().max(300, "Keep it under 300 characters"),
  })
  .refine((a) => a.reason !== "restock" || a.change > 0, { path: ["change"], message: "A restock adds units, so enter a number above 0" })
  .refine((a) => a.reason !== "damage" || a.change < 0, { path: ["change"], message: "Damaged units are taken out, so enter a number below 0" });

export const inventory = new Hono<AppEnv>()
  .use(requireRole("admin"))

  .get("/products/:id/stock", async (c) => {
    const id = Number(c.req.param("id"));
    const cursor = intParam(c, "cursor");
    const [[product], units, rows] = await db.batch([
      db.select({ id: products.id, stock: products.stock, sku: products.sku }).from(products).where(eq(products.id, id)).limit(1),
      db
        .select({ id: productVariants.id, label: productVariants.label, sku: productVariants.sku, stock: productVariants.stock })
        .from(productVariants)
        .where(eq(productVariants.productId, id))
        .orderBy(asc(productVariants.sortOrder)),
      db
        .select({
          id: stockMovements.id,
          variantId: stockMovements.variantId,
          change: stockMovements.change,
          balance: stockMovements.balance,
          reason: stockMovements.reason,
          orderId: stockMovements.orderId,
          note: stockMovements.note,
          actor: stockMovements.actor,
          createdAt: stockMovements.createdAt,
        })
        .from(stockMovements)
        .where(and(eq(stockMovements.productId, id), cursor != null ? lt(stockMovements.id, cursor) : undefined))
        .orderBy(desc(stockMovements.id))
        .limit(PAGE_SIZE + 1),
    ]);
    if (!product) return c.json({ error: "We couldn't find this product — it may have been removed." }, 404);
    const more = rows.length > PAGE_SIZE;
    const movements = more ? rows.slice(0, PAGE_SIZE) : rows;
    return c.json({
      units: units.length ? units : [{ id: null, label: null, sku: product.sku, stock: product.stock }],
      movements,
      nextCursor: more ? movements[movements.length - 1]!.id : null,
    });
  })

  .post("/products/:id/stock", async (c) => {
    const id = Number(c.req.param("id"));
    const parsed = adjustSchema.safeParse(await readJson(c.req.raw));
    if (!parsed.success) return c.json({ error: "Please fix the highlighted fields.", errors: fieldErrors(parsed.error) }, 400);
    const { variantId, change, reason, note } = parsed.data;

    const [[product], variants] = await db.batch([
      db.select({ slug: products.slug, name: products.name }).from(products).where(eq(products.id, id)).limit(1),
      db.select({ id: productVariants.id, key: productVariants.variantKey, label: productVariants.label }).from(productVariants).where(eq(productVariants.productId, id)),
    ]);
    if (!product) return c.json({ error: "We couldn't find this product — it may have been removed." }, 404);
    const variant = variantId ? variants.find((v) => v.id === variantId) : null;
    if (variants.length && !variant) return c.json({ error: "Please fix the highlighted fields.", errors: { variantId: "Pick a size" } }, 400);

    const line = { slug: product.slug, variantKey: variant?.key ?? null, qty: Math.abs(change) };
    const actor = actorMeta(c);
    const label = variant ? `${product.name} (${variant.label})` : product.name;
    await db.batch([
      auditStatement({
        ...actor,
        action: "stock_adjust",
        entityType: "product",
        entityId: id,
        summary: `${label}: ${change > 0 ? "+" : ""}${change} (${reason})${note ? ` · ${note}` : ""}`,
      }),
      ...moveStock([line], change > 0 ? 1 : -1, { reason, actor: actor.actor, note: note || null }),
    ]);
    if (change < 0) c.executionCtx.waitUntil(alertLowStock([line]));
    return c.json({ ok: true });
  });
