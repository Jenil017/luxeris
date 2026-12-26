import { Hono } from "hono";
import { and, asc, desc, eq, exists, gt, gte, inArray, isNotNull, isNull, like, lt, lte, or, sql, type SQL } from "drizzle-orm";
import { db } from "@lux/core/db";
import { products, productVariants, orders, orderItems, orderEvents, users } from "@lux/core/db/schema";
import { ALL_STATUSES, STATUS_LABEL, nextStatuses } from "@lux/core/orders";
import { returnStock } from "@lux/core/stock";
import { sendOrderStatusEmail } from "@lux/core/email";
import { cashfreeConfigured, refundCashfreeOrder } from "@lux/core/cashfree";
import { cancelShipOrder, ShiprocketError } from "@lux/core/shiprocket";
import { CATEGORIES } from "@lux/core/products";
import type { CategoryId } from "@lux/core/types";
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
const LOW_STOCK = 10;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};
const CATEGORY_IDS = Object.keys(CATEGORIES) as CategoryId[];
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

// One per line: key | label | price | mrp
const parseVariants = (v: FormValue) =>
  lines(v)
    .map((line, i) => {
      const [key, label, price, mrp] = line.split("|").map((x) => x.trim());
      return {
        variantKey: key ?? "",
        label: label || key || "",
        price: Number(price) || 0,
        mrp: Number(mrp) || Number(price) || 0,
        sortOrder: i,
      };
    })
    .filter((x) => x.variantKey);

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

function productsWhere(c: Ctx): SQL | undefined {
  const q = textParam(c, "q");
  const category = listParam(c, "category", CATEGORY_IDS);
  const state = oneOf(c, "state", ["active", "inactive", "deleted"] as const);
  const featured = oneOf(c, "featured", ["yes", "no"] as const);
  const stock = oneOf(c, "stock", ["out", "low", "in"] as const);
  const min = intParam(c, "min");
  const max = intParam(c, "max");
  return and(
    q ? or(like(products.name, contains(q)), like(products.slug, contains(q))) : undefined,
    category.length ? inArray(products.category, category) : undefined,
    // Deleted products are hidden unless asked for explicitly.
    state === "deleted" ? isNotNull(products.deletedAt) : isNull(products.deletedAt),
    state === "active" ? eq(products.active, true) : state === "inactive" ? eq(products.active, false) : undefined,
    featured ? eq(products.featured, featured === "yes") : undefined,
    stock === "out"
      ? lte(products.stock, 0)
      : stock === "low"
        ? and(gt(products.stock, 0), lt(products.stock, LOW_STOCK))
        : stock === "in"
          ? gte(products.stock, LOW_STOCK)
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
    const liveProduct = and(eq(products.active, true), isNull(products.deletedAt));
    const [[kpis], toPack, lowStock] = await db.batch([
      db
        .select({
          toPack: sql<number>`(select count(*) from ${orders} where ${orders.status} = 'confirmed')`,
          inTransit: sql<number>`(select count(*) from ${orders} where ${orders.status} in ('shipped', 'out_for_delivery'))`,
          codPending: sql<number>`(select count(*) from ${orders} where ${orders.paymentMethod} = 'cod' and ${orders.paymentStatus} = 'pending' and ${orders.status} != 'cancelled')`,
          revenue30d: sql<number>`(select coalesce(sum(${orders.total}), 0) from ${orders} where ${orders.paymentStatus} = 'paid' and ${orders.createdAt} >= ${since.getTime()})`,
          lowStock: sql<number>`(select count(*) from ${products} where ${products.active} = 1 and ${products.deletedAt} is null and ${products.stock} > 0 and ${products.stock} < ${LOW_STOCK})`,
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
        .where(and(liveProduct, lt(products.stock, LOW_STOCK)))
        .orderBy(asc(products.stock))
        .limit(8),
    ]);
    return c.json({ kpis, since: since.toISOString(), toPack, lowStock });
  })

  .get("/products", async (c) => {
    const where = productsWhere(c);
    const cursor = intParam(c, "cursor");
    const [rows, total] = await Promise.all([
      db
        .select({
          id: products.id,
          slug: products.slug,
          name: products.name,
          category: products.category,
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
    const stock = Number(form.get("stock"));
    const weightGrams = Number(form.get("weightGrams"));
    const category = field(form, "category") || "skincare";

    const errors: Record<string, string> = {};
    if (!name) errors.name = "Name is required.";
    if (!slug) errors.slug = "Slug is required.";
    else if (!/^[a-z0-9-]{1,120}$/.test(slug)) errors.slug = "Use lowercase letters, numbers and hyphens only.";
    if (!(CATEGORY_IDS as readonly string[]).includes(category)) errors.category = "Pick a valid category.";
    if (!Number.isInteger(price) || price < 0) errors.price = "Price must be a whole number of rupees, 0 or more.";
    if (!Number.isInteger(mrp) || mrp < 0) errors.mrp = "MRP must be a whole number of rupees, 0 or more.";
    if (!errors.price && !errors.mrp && mrp < price) errors.mrp = "MRP can't be lower than the selling price.";
    if (!Number.isInteger(stock) || stock < 0) errors.stock = "Stock must be a whole number, 0 or more.";
    if (!Number.isInteger(weightGrams) || weightGrams < 10 || weightGrams > 20_000) errors.weightGrams = "Weight must be a whole number of grams, 10 to 20000.";
    if (!Number.isFinite(rating) || rating < 0 || rating > 5) errors.rating = "Rating must be between 0 and 5.";
    if (!Number.isInteger(reviewCount) || reviewCount < 0) errors.reviewCount = "Review count must be 0 or more.";
    if (Object.keys(errors).length) return c.json({ error: "Please fix the highlighted fields.", errors }, 400);

    const data = {
      slug,
      name,
      category,
      tagline: field(form, "tagline").slice(0, 200),
      shortDescription: field(form, "shortDescription").slice(0, 500),
      description: lines(form.get("description")),
      highlights: lines(form.get("highlights")),
      ingredients: field(form, "ingredients") || null,
      howToUse: lines(form.get("howToUse")),
      price,
      mrp,
      rating,
      reviewCount,
      stock,
      weightGrams,
      image: field(form, "image"),
      gallery: lines(form.get("gallery")),
      badges: csv(form.get("badges")),
      featured: form.get("featured") === "on",
      active: form.get("active") === "on",
      updatedAt: new Date(),
    };
    const variants = parseVariants(form.get("variants"));

    const [clash] = await db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.slug, slug), id ? sql`${products.id} != ${id}` : undefined))
      .limit(1);
    if (clash) return c.json({ error: "Please fix the highlighted fields.", errors: { slug: "That slug is already in use." } }, 400);

    let productId: number;
    let before: unknown = null;
    if (id) {
      const [existing] = await db.select().from(products).where(eq(products.id, id)).limit(1);
      if (!existing) return c.json({ error: "We couldn't find this product — it may have been removed." }, 404);
      before = existing;
      productId = id;
    } else {
      const [row] = await db.insert(products).values(data).returning({ id: products.id });
      productId = row!.id;
    }

    // Product row (on update), its variants and the audit record commit together.
    await db.batch([
      db.delete(productVariants).where(eq(productVariants.productId, productId)),
      ...(id ? [db.update(products).set(data).where(eq(products.id, productId))] : []),
      ...(variants.length ? [db.insert(productVariants).values(variants.map((v) => ({ ...v, productId })))] : []),
      auditStatement({
        ...actorMeta(c),
        action: id ? "product_update" : "product_create",
        entityType: "product",
        entityId: productId,
        summary: `${id ? "Updated" : "Created"} product "${name}"`,
        before,
        after: { ...data, variants },
      }),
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
      ? await db.select({ slug: orderItems.slug, qty: orderItems.qty }).from(orderItems).where(eq(orderItems.orderId, id))
      : [];

    // Status, timeline event, restock and audit record commit together.
    await db.batch([
      db.update(orders).set({ status, courier, trackingNumber }).where(eq(orders.id, id)),
      ...(moving || note ? [db.insert(orderEvents).values({ orderId: id, status, note })] : []),
      ...returnStock(items),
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
