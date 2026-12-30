import { Hono } from "hono";
import { z } from "zod";
import { and, asc, desc, eq, exists, gt, gte, inArray, isNotNull, isNull, like, lt, lte, or, sql, type SQL } from "drizzle-orm";
import { db } from "@lux/core/db";
import { products, productVariants, orders, orderItems, orderEvents, users } from "@lux/core/db/schema";
import { ALL_STATUSES, STATUS_LABEL, nextStatuses } from "@lux/core/orders";
import { returnStock, STOCK_LINE } from "@lux/core/stock";
import { sendOrderStatusEmail } from "@lux/core/email";
import { cashfreeConfigured, refundCashfreeOrder } from "@lux/core/cashfree";
import { cancelShipOrder, ShiprocketError } from "@lux/core/shiprocket";
import { listMasters, getStore } from "@lux/core/settings";
import { MASTER_KEY_RE } from "@lux/core/masters";
import { moveStock } from "@lux/core/stock";
import { auditStatement } from "@lux/core/audit";
import {
  actorMeta,
  dateParam,
  field,
  intParam,
  listParam,
  oneOf,
  requireRole,
  textParam,
  type AppEnv,
  type Ctx,
} from "../lib";

// Lists use keyset pagination on the primary key (ids are monotonic with
// created_at, so "newest first" = id desc). `total` is counted over the same
// WHERE and only sent with the first page — the UI must never sum loaded pages.
const PAGE_SIZE = 25;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};
const PAYMENT_STATUSES = ["paid", "pending", "refunded"] as const;
// Hard cap on one CSV export; narrow the filters (e.g. a date range) beyond it.
const EXPORT_LIMIT = 5000;
const PAYMENT_METHODS = ["cod", "cashfree"] as const;

type FormValue = ReturnType<FormData["get"]>;

// SQLite LIKE is case-insensitive for ASCII (admin-only search; wildcards harmless).
const contains = (q: string) => `%${q}%`;

const lines = (v: FormValue) =>
  String(v ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

const csv = (v: FormValue) =>
  String(v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const SKU_RE = /^[A-Z0-9][A-Z0-9-]{0,39}$/;

/** JSON from a hidden form field (the variant editor serialises its rows into one). */
function parseJsonField(v: FormValue): unknown {
  try {
    return JSON.parse(String(v ?? "[]"));
  } catch {
    return null;
  }
}

const variantsSchema = z
  .array(
    z.object({
      key: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{1,40}$/, "Size keys use lowercase letters, numbers and hyphens."),
      label: z.string().trim().min(1, "Every size needs a label.").max(80),
      price: z.number().int().min(0, "Size prices are whole rupees, 0 or more."),
      mrp: z.number().int().min(0),
      sku: z
        .string()
        .trim()
        .toUpperCase()
        .refine((v) => v === "" || SKU_RE.test(v), "Size SKUs use letters, numbers and hyphens, up to 40."),
      openingStock: z.number().int().min(0, "Opening stock can't be negative.").max(100_000),
    }).refine((v) => v.mrp >= v.price, "A size's MRP can't be lower than its price."),
  )
  .max(20, "At most 20 sizes.");

// Correlated subqueries must name the OUTER column with its table: inside a
// select-field sql template Drizzle renders columns unqualified, so
// `${orders.userId} = ${users.id}` became "user_id" = "id" and resolved both
// against orders (customer order counts came back wrong once).
const OUTER_USER_ID = sql.raw(`"users"."id"`);
const OUTER_ORDER_ID = sql.raw(`"orders"."id"`);

// What an order is, at a glance: its first line (name + current product image)
// and how many lines it has. Raw, fully qualified names: order_items and
// products both have "name" and "slug", and the template would render them bare.
const firstItem = {
  firstItemName: sql<string | null>`(select "order_items"."name" from "order_items" where "order_items"."order_id" = ${OUTER_ORDER_ID} order by "order_items"."id" limit 1)`,
  firstItemImage: sql<string | null>`(select "products"."image" from "order_items" join "products" on "products"."slug" = "order_items"."slug" where "order_items"."order_id" = ${OUTER_ORDER_ID} order by "order_items"."id" limit 1)`,
  lineCount: sql<number>`(select count(*) from "order_items" where "order_items"."order_id" = ${OUTER_ORDER_ID})`,
};


/* ---------------------------- WHERE builders ---------------------------- */

function ordersWhere(c: Ctx): SQL | undefined {
  const q = textParam(c, "q");
  const status = listParam(c, "status", ALL_STATUSES);
  const payment = listParam(c, "payment", PAYMENT_STATUSES);
  const method = listParam(c, "method", PAYMENT_METHODS);
  const from = dateParam(c, "from");
  const to = dateParam(c, "to", true);
  const min = intParam(c, "min");
  const max = intParam(c, "max");
  const orderNo = /^#?\d+$/.test(q) ? Number(q.replace("#", "")) - 1000 : null;
  return and(
    q
      ? or(
          like(orders.customerName, contains(q)),
          like(orders.email, contains(q)),
          like(orders.phone, contains(q)),
          orderNo && orderNo > 0 ? eq(orders.id, orderNo) : undefined,
        )
      : undefined,
    status.length ? inArray(orders.status, status) : undefined,
    payment.length ? inArray(orders.paymentStatus, payment) : undefined,
    method.length ? inArray(orders.paymentMethod, method) : undefined,
    from ? gte(orders.createdAt, from) : undefined,
    to ? lte(orders.createdAt, to) : undefined,
    min != null ? gte(orders.total, min) : undefined,
    max != null ? lte(orders.total, max) : undefined,
  );
}

function productsWhere(c: Ctx, lowStockAt: number): SQL | undefined {
  const q = textParam(c, "q");
  const category = (c.req.query("category") ?? "").split(",").filter((k) => MASTER_KEY_RE.test(k));
  const state = oneOf(c, "state", ["active", "inactive", "deleted"] as const);
  const featured = oneOf(c, "featured", ["yes", "no"] as const);
  const stock = oneOf(c, "stock", ["out", "low", "in"] as const);
  const min = intParam(c, "min");
  const max = intParam(c, "max");
  return and(
    q ? or(like(products.name, contains(q)), like(products.slug, contains(q)), like(products.sku, contains(q))) : undefined,
    category.length ? inArray(products.category, category) : undefined,
    // Deleted products are hidden unless asked for explicitly.
    state === "deleted" ? isNotNull(products.deletedAt) : isNull(products.deletedAt),
    state === "active" ? eq(products.active, true) : state === "inactive" ? eq(products.active, false) : undefined,
    featured ? eq(products.featured, featured === "yes") : undefined,
    stock === "out"
      ? lte(products.stock, 0)
      : stock === "low"
        ? and(gt(products.stock, 0), lte(products.stock, lowStockAt))
        : stock === "in"
          ? gt(products.stock, lowStockAt)
          : undefined,
    min != null ? gte(products.price, min) : undefined,
    max != null ? lte(products.price, max) : undefined,
  );
}

function customersWhere(c: Ctx): SQL | undefined {
  const q = textParam(c, "q");
  const from = dateParam(c, "from");
  const to = dateParam(c, "to", true);
  const hasOrders = oneOf(c, "orders", ["yes", "no"] as const);
  const placed = exists(db.select({ one: sql`1` }).from(orders).where(sql`${orders.userId} = ${OUTER_USER_ID}`));
  return and(
    q ? or(like(users.name, contains(q)), like(users.email, contains(q)), like(users.phone, contains(q))) : undefined,
    from ? gte(users.createdAt, from) : undefined,
    to ? lte(users.createdAt, to) : undefined,
    hasOrders === "yes" ? placed : hasOrders === "no" ? sql`not ${placed}` : undefined,
  );
}

/** Keyset page: rows after `cursor`, one extra row to know if there's more. */
function page<T extends { id: number }>(rows: T[]) {
  const more = rows.length > PAGE_SIZE;
  const slice = more ? rows.slice(0, PAGE_SIZE) : rows;
  return { rows: slice, nextCursor: more ? slice[slice.length - 1]!.id : null };
}

/* -------------------------------- Routes -------------------------------- */

export const admin = new Hono<AppEnv>()
  .use(requireRole("admin"))

  // Dashboard: actionable counts (each maps to a filtered list) + two
  // "needs you today" panels. One batch = one round trip to Turso.
  .get("/stats", async (c) => {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const { lowStockAt } = await getStore();
    const liveProduct = and(eq(products.active, true), isNull(products.deletedAt));
    const [[kpis], toPack, lowStock] = await db.batch([
      db
        .select({
          toPack: sql<number>`(select count(*) from ${orders} where ${orders.status} = 'confirmed')`,
          inTransit: sql<number>`(select count(*) from ${orders} where ${orders.status} in ('shipped', 'out_for_delivery'))`,
          codPending: sql<number>`(select count(*) from ${orders} where ${orders.paymentMethod} = 'cod' and ${orders.paymentStatus} = 'pending' and ${orders.status} != 'cancelled')`,
          revenue30d: sql<number>`(select coalesce(sum(${orders.total}), 0) from ${orders} where ${orders.paymentStatus} = 'paid' and ${orders.createdAt} >= ${since.getTime()})`,
          lowStock: sql<number>`(select count(*) from ${products} where ${products.active} = 1 and ${products.deletedAt} is null and ${products.stock} > 0 and ${products.stock} <= ${lowStockAt})`,
          outOfStock: sql<number>`(select count(*) from ${products} where ${products.active} = 1 and ${products.deletedAt} is null and ${products.stock} <= 0)`,
          newCustomers30d: sql<number>`(select count(*) from ${users} where ${users.createdAt} >= ${since.getTime()})`,
        })
        .from(sql`(select 1)`),
      // Oldest first: the order waiting longest gets packed first.
      db
        .select({
          id: orders.id,
          customerName: orders.customerName,
          total: orders.total,
          paymentMethod: orders.paymentMethod,
          paymentStatus: orders.paymentStatus,
          createdAt: orders.createdAt,
          ...firstItem,
        })
        .from(orders)
        .where(eq(orders.status, "confirmed"))
        .orderBy(asc(orders.id))
        .limit(8),
      db
        .select({ id: products.id, name: products.name, stock: products.stock })
        .from(products)
        .where(and(liveProduct, lte(products.stock, lowStockAt)))
        .orderBy(asc(products.stock))
        .limit(8),
    ]);
    return c.json({ kpis, since: since.toISOString(), toPack, lowStock });
  })

  .get("/products", async (c) => {
    const where = productsWhere(c, (await getStore()).lowStockAt);
    const cursor = intParam(c, "cursor");
    const [rows, total] = await Promise.all([
      db
        .select({
          id: products.id,
          slug: products.slug,
          name: products.name,
          category: products.category,
          sku: products.sku,
          price: products.price,
          mrp: products.mrp,
          stock: products.stock,
          image: products.image,
          active: products.active,
          featured: products.featured,
          deletedAt: products.deletedAt,
          updatedAt: products.updatedAt,
        })
        .from(products)
        .where(and(where, cursor != null ? gt(products.id, cursor) : undefined))
        .orderBy(asc(products.id))
        .limit(PAGE_SIZE + 1),
      cursor == null ? db.$count(products, where) : Promise.resolve(null),
    ]);
    return c.json({ ...page(rows), total });
  })

  .get("/products/:id", async (c) => {
    const id = Number(c.req.param("id"));
    const [[product], variants] = await db.batch([
      db.select().from(products).where(eq(products.id, id)).limit(1),
      db.select().from(productVariants).where(eq(productVariants.productId, id)).orderBy(asc(productVariants.sortOrder)),
    ]);
    if (!product) return c.json({ error: "We couldn't find this product — it may have been removed." }, 404);
    return c.json({ product, variants });
  })

  // Create (no id) or update (with id). Field errors come back inline.
  // Stock is never set here once a product exists: it moves only through
  // orders and Adjust stock, so every change has a history row (D-11).
  .post("/products", async (c) => {
    const form = await c.req.formData();
    const idRaw = field(form, "id");
    const id = idRaw ? Number(idRaw) : null;
    const slug = field(form, "slug");
    const name = field(form, "name").slice(0, 200);
    const price = Number(form.get("price"));
    const mrp = Number(form.get("mrp"));
    const rating = Number(form.get("rating"));
    const reviewCount = Number(form.get("reviewCount"));
    const openingStock = Number(form.get("openingStock") || 0);
    const weightGrams = Number(form.get("weightGrams"));
    const returnWindowDays = Number(form.get("returnWindowDays") || 0);
    const category = field(form, "category");
    const taxClass = field(form, "taxClass") || null;
    const sku = field(form, "sku").toUpperCase() || null;
    const variantsResult = variantsSchema.safeParse(parseJsonField(form.get("variants")));

    const [categories, taxClasses] = await Promise.all([listMasters("category"), listMasters("tax_class")]);
    const errors: Record<string, string> = {};
    if (!name) errors.name = "Name is required.";
    if (!slug) errors.slug = "Slug is required.";
    else if (!/^[a-z0-9-]{1,120}$/.test(slug)) errors.slug = "Use lowercase letters, numbers and hyphens only.";
    if (!categories.some((m) => m.key === category)) errors.category = "Pick a category.";
    if (taxClass && !taxClasses.some((m) => m.key === taxClass)) errors.taxClass = "Pick a tax class.";
    if (sku && !SKU_RE.test(sku)) errors.sku = "Letters, numbers and hyphens, up to 40.";
    if (!Number.isInteger(price) || price < 0) errors.price = "Price must be a whole number of rupees, 0 or more.";
    if (!Number.isInteger(mrp) || mrp < 0) errors.mrp = "MRP must be a whole number of rupees, 0 or more.";
    if (!errors.price && !errors.mrp && mrp < price) errors.mrp = "MRP can't be lower than the selling price.";
    if (!id && (!Number.isInteger(openingStock) || openingStock < 0 || openingStock > 100_000)) errors.openingStock = "Opening stock must be a whole number, 0 or more.";
    if (!Number.isInteger(weightGrams) || weightGrams < 10 || weightGrams > 20_000) errors.weightGrams = "Weight must be a whole number of grams, 10 to 20000.";
    if (!Number.isInteger(returnWindowDays) || returnWindowDays < 0 || returnWindowDays > 90) errors.returnWindowDays = "0 to 90 days.";
    if (!Number.isFinite(rating) || rating < 0 || rating > 5) errors.rating = "Rating must be between 0 and 5.";
    if (!Number.isInteger(reviewCount) || reviewCount < 0) errors.reviewCount = "Review count must be 0 or more.";
    if (!variantsResult.success) errors.variants = variantsResult.error.issues[0]?.message ?? "Check the sizes.";
    const variants = variantsResult.success ? variantsResult.data : [];
    const keys = variants.map((v) => v.key);
    if (new Set(keys).size !== keys.length) errors.variants = "Each size needs its own key.";
    const skus = [sku, ...variants.map((v) => v.sku)].filter((x): x is string => !!x);
    if (new Set(skus).size !== skus.length) errors.sku = "Each SKU can be used once.";
    if (Object.keys(errors).length) return c.json({ error: "Please fix the highlighted fields.", errors }, 400);

    const [[clash], skuClash] = await db.batch([
      db
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.slug, slug), id ? sql`${products.id} != ${id}` : undefined))
        .limit(1),
      skus.length
        ? db
            .select({ productId: productVariants.productId, sku: productVariants.sku })
            .from(productVariants)
            .where(inArray(productVariants.sku, skus))
            .union(db.select({ productId: products.id, sku: products.sku }).from(products).where(inArray(products.sku, skus)))
        : db.select({ productId: products.id, sku: products.sku }).from(products).where(sql`0`),
    ]);
    if (clash) return c.json({ error: "Please fix the highlighted fields.", errors: { slug: "That slug is already in use." } }, 400);
    const takenSku = skuClash.find((r) => r.productId !== id);
    if (takenSku) return c.json({ error: "Please fix the highlighted fields.", errors: { sku: `SKU ${takenSku.sku} is used by another product.` } }, 400);

    const cheapest = variants.length ? variants.reduce((a, b) => (b.price < a.price ? b : a)) : null;
    const data = {
      slug,
      name,
      category,
      sku: variants.length ? null : sku,
      taxClass,
      returnable: form.get("returnable") === "on",
      exchangeable: form.get("exchangeable") === "on",
      returnWindowDays,
      tagline: field(form, "tagline").slice(0, 200),
      shortDescription: field(form, "shortDescription").slice(0, 500),
      description: lines(form.get("description")),
      highlights: lines(form.get("highlights")),
      ingredients: field(form, "ingredients") || null,
      howToUse: lines(form.get("howToUse")),
      // With sizes, the card price is the cheapest size.
      price: cheapest?.price ?? price,
      mrp: cheapest?.mrp ?? mrp,
      rating,
      reviewCount,
      weightGrams,
      image: field(form, "image"),
      gallery: lines(form.get("gallery")),
      badges: csv(form.get("badges")),
      featured: form.get("featured") === "on",
      active: form.get("active") === "on",
      updatedAt: new Date(),
    };

    let productId: number;
    let before: { product: unknown; variants: { id: number; variantKey: string }[] } | null = null;
    if (id) {
      const [[existing], oldVariants] = await db.batch([
        db.select().from(products).where(eq(products.id, id)).limit(1),
        db.select().from(productVariants).where(eq(productVariants.productId, id)),
      ]);
      if (!existing) return c.json({ error: "We couldn't find this product — it may have been removed." }, 404);
      before = { product: existing, variants: oldVariants };
      productId = id;
    } else {
      const [row] = await db.insert(products).values({ ...data, stock: 0 }).returning({ id: products.id });
      productId = row!.id;
    }

    // Variants are matched by key, so ids (and their stock + history) survive
    // an edit. New sizes start at their opening stock; removed ones are deleted.
    const old = before?.variants ?? [];
    const removed = old.filter((o) => !keys.includes(o.variantKey));
    const added = variants.filter((v) => !old.some((o) => o.variantKey === v.key));
    const actor = actorMeta(c);
    const opening = [
      ...added.filter((v) => v.openingStock > 0).map((v) => ({ slug, variantKey: v.key, qty: v.openingStock })),
      ...(!id && !variants.length && openingStock > 0 ? [{ slug, variantKey: null, qty: openingStock }] : []),
    ];

    // Product row, its variants, opening stock and the audit record commit together.
    await db.batch([
      auditStatement({
        ...actor,
        action: id ? "product_update" : "product_create",
        entityType: "product",
        entityId: productId,
        summary: `${id ? "Updated" : "Created"} product "${name}"`,
        before,
        after: { ...data, variants },
      }),
      ...(id ? [db.update(products).set(data).where(eq(products.id, productId))] : []),
      ...(removed.length ? [db.delete(productVariants).where(inArray(productVariants.id, removed.map((r) => r.id)))] : []),
      ...variants
        .filter((v) => old.some((o) => o.variantKey === v.key))
        .map((v) =>
          db
            .update(productVariants)
            .set({ label: v.label, price: v.price, mrp: v.mrp, sku: v.sku || null, sortOrder: variants.indexOf(v) })
            .where(and(eq(productVariants.productId, productId), eq(productVariants.variantKey, v.key))),
        ),
      ...(added.length
        ? [
            db.insert(productVariants).values(
              added.map((v) => ({ productId, variantKey: v.key, label: v.label, price: v.price, mrp: v.mrp, sku: v.sku || null, stock: 0, sortOrder: variants.indexOf(v) })),
            ),
          ]
        : []),
      ...moveStock(opening, 1, { reason: "opening", actor: actor.actor, note: "Opening stock" }),
      // With sizes, the product's stock is always the sum of theirs.
      ...(variants.length || removed.length
        ? [
            db
              .update(products)
              .set({ stock: sql`(select coalesce(sum("product_variants"."stock"), 0) from "product_variants" where "product_variants"."product_id" = "products"."id")` })
              .where(eq(products.id, productId)),
          ]
        : []),
    ]);
    return c.json({ ok: true, id: productId }, id ? 200 : 201);
  })

  // Soft delete: the row (and slug) stays for order history and can be restored.
  .delete("/products/:id", async (c) => {
    const id = Number(c.req.param("id"));
    const [p] = await db.select({ name: products.name }).from(products).where(and(eq(products.id, id), isNull(products.deletedAt))).limit(1);
    if (!p) return c.json({ error: "We couldn't find this product — it may already be deleted." }, 404);
    await db.batch([
      db.update(products).set({ deletedAt: new Date(), active: false, updatedAt: new Date() }).where(eq(products.id, id)),
      auditStatement({ ...actorMeta(c), action: "product_delete", entityType: "product", entityId: id, summary: `Deleted product "${p.name}"` }),
    ]);
    return c.json({ ok: true });
  })

  // Restore comes back inactive, so it never reappears in the store by surprise.
  .post("/products/:id/restore", async (c) => {
    const id = Number(c.req.param("id"));
    const [p] = await db.select({ name: products.name }).from(products).where(and(eq(products.id, id), isNotNull(products.deletedAt))).limit(1);
    if (!p) return c.json({ error: "We couldn't find a deleted product with that id." }, 404);
    await db.batch([
      db.update(products).set({ deletedAt: null, updatedAt: new Date() }).where(eq(products.id, id)),
      auditStatement({ ...actorMeta(c), action: "product_restore", entityType: "product", entityId: id, summary: `Restored product "${p.name}" (inactive)` }),
    ]);
    return c.json({ ok: true });
  })

  .get("/orders", async (c) => {
    const where = ordersWhere(c);
    const cursor = intParam(c, "cursor");
    const [rows, total] = await Promise.all([
      db
        .select({
          id: orders.id,
          customerName: orders.customerName,
          email: orders.email,
          phone: orders.phone,
          city: orders.city,
          status: orders.status,
          paymentMethod: orders.paymentMethod,
          paymentStatus: orders.paymentStatus,
          total: orders.total,
          createdAt: orders.createdAt,
          itemCount: sql<number>`(select coalesce(sum(${orderItems.qty}), 0) from ${orderItems} where ${orderItems.orderId} = ${OUTER_ORDER_ID})`,
          ...firstItem,
        })
        .from(orders)
        .where(and(where, cursor != null ? lt(orders.id, cursor) : undefined))
        .orderBy(desc(orders.id))
        .limit(PAGE_SIZE + 1),
      cursor == null ? db.$count(orders, where) : Promise.resolve(null),
    ]);
    return c.json({ ...page(rows), total });
  })

  // Every order matching the list's filters, flat, for a CSV export (built in
  // the browser so the download rides the normal authenticated client).
  .get("/orders/export", async (c) => {
    const rows = await db
      .select({
        id: orders.id,
        createdAt: orders.createdAt,
        customerName: orders.customerName,
        email: orders.email,
        phone: orders.phone,
        address: orders.address,
        city: orders.city,
        state: orders.state,
        pincode: orders.pincode,
        status: orders.status,
        paymentMethod: orders.paymentMethod,
        paymentStatus: orders.paymentStatus,
        subtotal: orders.subtotal,
        discount: orders.discount,
        couponCode: orders.couponCode,
        shipping: orders.shipping,
        total: orders.total,
        courier: orders.courier,
        trackingNumber: orders.trackingNumber,
        gatewayPaymentId: orders.gatewayPaymentId,
        items: sql<string>`(select group_concat(${orderItems.name} || coalesce(' (' || ${orderItems.variantLabel} || ')', '') || ' x' || ${orderItems.qty}, '; ') from ${orderItems} where ${orderItems.orderId} = ${OUTER_ORDER_ID})`,
      })
      .from(orders)
      .where(ordersWhere(c))
      .orderBy(desc(orders.id))
      .limit(EXPORT_LIMIT + 1);
    const truncated = rows.length > EXPORT_LIMIT;
    return c.json({ rows: truncated ? rows.slice(0, EXPORT_LIMIT) : rows, truncated });
  })

  .get("/orders/:id", async (c) => {
    const id = Number(c.req.param("id"));
    const [[order], items, events] = await db.batch([
      db.select().from(orders).where(eq(orders.id, id)).limit(1),
      // Image from the live product row (snapshots don't keep one); null if it was hard-deleted.
      db
        .select({
          id: orderItems.id,
          slug: orderItems.slug,
          name: orderItems.name,
          variantLabel: orderItems.variantLabel,
          price: orderItems.price,
          qty: orderItems.qty,
          image: products.image,
        })
        .from(orderItems)
        .leftJoin(products, eq(products.slug, orderItems.slug))
        .where(eq(orderItems.orderId, id))
        .orderBy(asc(orderItems.id)),
      db.select().from(orderEvents).where(eq(orderEvents.orderId, id)).orderBy(asc(orderEvents.createdAt)),
    ]);
    if (!order) return c.json({ error: "We couldn't find this order." }, 404);
    return c.json({ order, items, events });
  })

  .post("/orders/:id/status", async (c) => {
    const id = Number(c.req.param("id"));
    const form = await c.req.formData();
    const status = field(form, "status");
    if (!ALL_STATUSES.includes(status)) return c.json({ error: "Pick a valid status." }, 400);
    const note = field(form, "note").slice(0, 500) || null;
    const courier = field(form, "courier").slice(0, 120) || null;
    const trackingNumber = field(form, "trackingNumber").slice(0, 120) || null;

    const [o] = await db
      .select({
        status: orders.status,
        courier: orders.courier,
        trackingNumber: orders.trackingNumber,
        email: orders.email,
        customerName: orders.customerName,
        shipOrderId: orders.shipOrderId,
      })
      .from(orders)
      .where(eq(orders.id, id))
      .limit(1);
    if (!o) return c.json({ error: "We couldn't find this order." }, 404);

    // Same status = edit courier / tracking only; a timeline entry only if there's a note.
    const moving = status !== o.status;
    if (moving && !nextStatuses(o.status).includes(status)) {
      return c.json(
        {
          error:
            o.status === "cancelled" || o.status === "delivered"
              ? `This order is ${STATUS_LABEL[o.status]?.toLowerCase()}, so its status can't change.`
              : `An order can't go from ${STATUS_LABEL[o.status] ?? o.status} back to ${STATUS_LABEL[status] ?? status}.`,
        },
        409,
      );
    }
    if (o.status === "cancelled") return c.json({ error: "This order is cancelled, so it can't be changed." }, 409);
    const cancelling = moving && status === "cancelled";
    // Booked on Shiprocket: cancel there first, or the courier still collects the parcel.
    if (cancelling && o.shipOrderId) {
      try {
        await cancelShipOrder(o.shipOrderId);
      } catch (err) {
        if (!(err instanceof ShiprocketError)) throw err;
        return c.json({ error: err.message }, 502);
      }
    }
    const items = cancelling
      ? await db.select(STOCK_LINE).from(orderItems).where(eq(orderItems.orderId, id))
      : [];

    // Only if the status is still the one read above: a customer cancel or the
    // courier webhook in between makes this lose (409) instead of overwriting it,
    // so a cancelled order can't be revived and stock never returns twice.
    const [won] = await db
      .update(orders)
      .set({ status, courier, trackingNumber })
      .where(and(eq(orders.id, id), eq(orders.status, o.status)))
      .returning({ id: orders.id });
    if (!won) return c.json({ error: "This order just changed (the customer or the courier updated it). Reload the page and try again." }, 409);

    // ponytail: not in one batch with the status change above (the batch can't
    // depend on it); if this fails the status moved without its timeline row,
    // restock or audit, same trade as the customer cancel in account.ts.
    await db.batch([
      auditStatement({
        ...actorMeta(c),
        action: "order_status",
        entityType: "order",
        entityId: id,
        summary: moving
          ? `Order #${1000 + id}: ${STATUS_LABEL[o.status] ?? o.status} → ${STATUS_LABEL[status] ?? status}${cancelling ? " (items restocked)" : ""}`
          : `Order #${1000 + id}: delivery details updated`,
        before: { status: o.status, courier: o.courier, trackingNumber: o.trackingNumber },
        after: { status, courier, trackingNumber, note },
      }),
      ...(moving || note ? [db.insert(orderEvents).values({ orderId: id, status, note })] : []),
      ...returnStock(items, { reason: "cancel", orderId: id, actor: "admin" }),
    ]);
    // Shipped / out for delivery / delivered: tell the customer (no-op otherwise).
    if (moving) {
      c.executionCtx.waitUntil(
        sendOrderStatusEmail({
          orderNo: String(1000 + id),
          email: o.email,
          customerName: o.customerName,
          status,
          courier,
          trackingNumber,
        }),
      );
    }
    return c.json({ ok: true });
  })

  // Record cash collected for a COD order (or undo a mistaken mark), and record
  // a refund made for a cancelled, paid order. Online payments are only ever
  // marked paid by the verified Cashfree flow, never by hand; the refund itself
  // is issued in Cashfree (or by hand for COD cash) — this only records it.
  .post("/orders/:id/payment", async (c) => {
    const id = Number(c.req.param("id"));
    const form = await c.req.formData();
    const paymentStatus = PAYMENT_STATUSES.find((v) => v === field(form, "paymentStatus"));
    if (!paymentStatus) return c.json({ error: "Pick a valid payment status." }, 400);

    const [o] = await db
      .select({ status: orders.status, paymentMethod: orders.paymentMethod, paymentStatus: orders.paymentStatus })
      .from(orders)
      .where(eq(orders.id, id))
      .limit(1);
    if (!o) return c.json({ error: "We couldn't find this order." }, 404);
    if (o.paymentStatus === paymentStatus) return c.json({ ok: true });
    if (paymentStatus === "refunded") {
      if (o.status !== "cancelled" || o.paymentStatus !== "paid")
        return c.json({ error: "Only a cancelled order that was paid can be marked refunded." }, 409);
    } else {
      if (o.paymentMethod !== "cod")
        return c.json({ error: "Only Cash on Delivery orders can be marked paid by hand. Online payments update automatically." }, 400);
      if (o.status === "cancelled")
        return c.json({ error: "This order is cancelled, so its payment can only be marked refunded." }, 409);
      if (o.paymentStatus === "refunded") return c.json({ error: "This order has been refunded." }, 409);
    }

    await db.batch([
      db.update(orders).set({ paymentStatus }).where(eq(orders.id, id)),
      auditStatement({
        ...actorMeta(c),
        action: "order_payment",
        entityType: "order",
        entityId: id,
        summary: `Order #${1000 + id}: ${paymentStatus === "refunded" ? "refund recorded" : paymentStatus === "paid" ? "COD cash received" : "COD marked unpaid"}`,
        before: { paymentStatus: o.paymentStatus },
        after: { paymentStatus },
      }),
    ]);
    return c.json({ ok: true });
  })

  // Refund a cancelled, paid online order through Cashfree (full amount), then
  // record it. Money moves here, so every precondition is re-checked server-side.
  .post("/orders/:id/refund", async (c) => {
    const id = Number(c.req.param("id"));
    if (!cashfreeConfigured()) return c.json({ error: "Cashfree isn't configured on this server." }, 503);
    const [o] = await db
      .select({
        status: orders.status,
        paymentMethod: orders.paymentMethod,
        paymentStatus: orders.paymentStatus,
        gatewayOrderId: orders.gatewayOrderId,
        total: orders.total,
      })
      .from(orders)
      .where(eq(orders.id, id))
      .limit(1);
    if (!o) return c.json({ error: "We couldn't find this order." }, 404);
    if (o.paymentStatus === "refunded") return c.json({ ok: true });
    if (o.status !== "cancelled" || o.paymentStatus !== "paid" || o.paymentMethod !== "cashfree" || !o.gatewayOrderId)
      return c.json({ error: "Only a cancelled order paid online can be refunded through Cashfree." }, 409);

    const refund = await refundCashfreeOrder(o.gatewayOrderId, o.total);
    if (!refund.ok) {
      console.error("Cashfree refund failed", { orderId: id, detail: refund.detail });
      return c.json({ error: "Cashfree didn't accept the refund. Check the Cashfree dashboard, then try again." }, 502);
    }
    if (refund.status === "CANCELLED")
      return c.json({ error: "Cashfree cancelled this refund. Check the Cashfree dashboard." }, 502);

    // ponytail: PENDING / ONHOLD are recorded as refunded; Cashfree settles them
    // later. Add a refund webhook if a pending refund ever fails in practice.
    await db.batch([
      db.update(orders).set({ paymentStatus: "refunded" }).where(eq(orders.id, id)),
      auditStatement({
        ...actorMeta(c),
        action: "order_refund",
        entityType: "order",
        entityId: id,
        summary: `Order #${1000 + id}: refunded ${o.total} INR via Cashfree (${refund.status}, refund ${refund.cfRefundId})`,
        before: { paymentStatus: o.paymentStatus },
        after: { paymentStatus: "refunded", cfRefundId: refund.cfRefundId, refundStatus: refund.status },
      }),
    ]);
    return c.json({ ok: true, refundStatus: refund.status });
  })

  .get("/customers", async (c) => {
    const where = customersWhere(c);
    const cursor = intParam(c, "cursor");
    const [rows, total] = await Promise.all([
      db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          phone: users.phone,
          createdAt: users.createdAt,
          orderCount: sql<number>`(select count(*) from ${orders} where ${orders.userId} = ${OUTER_USER_ID})`,
          spent: sql<number>`(select coalesce(sum(${orders.total}), 0) from ${orders} where ${orders.userId} = ${OUTER_USER_ID} and ${orders.paymentStatus} = 'paid')`,
        })
        .from(users)
        .where(and(where, cursor != null ? lt(users.id, cursor) : undefined))
        .orderBy(desc(users.id))
        .limit(PAGE_SIZE + 1),
      cursor == null ? db.$count(users, where) : Promise.resolve(null),
    ]);
    return c.json({ ...page(rows), total });
  })

  // Multipart image upload → R2. Returns the public URL to store on the product.
  .post("/upload", async (c) => {
    const form = await c.req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return c.json({ error: "Choose an image to upload." }, 400);
    const ext = IMAGE_TYPES[file.type];
    if (!ext) return c.json({ error: "Only JPEG, PNG, WebP, AVIF or GIF images are allowed." }, 400);
    if (file.size > MAX_UPLOAD_BYTES) return c.json({ error: "Image must be 5 MB or smaller." }, 400);

    const key = `products/${crypto.randomUUID()}.${ext}`;
    await c.env.MEDIA.put(key, await file.arrayBuffer(), {
      httpMetadata: { contentType: file.type, cacheControl: "public, max-age=31536000, immutable" },
    });
    return c.json({ url: `${c.env.R2_PUBLIC_URL.replace(/\/+$/, "")}/${key}` }, 201);
  });
