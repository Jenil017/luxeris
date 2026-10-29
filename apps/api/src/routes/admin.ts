import { Hono } from "hono";
import { and, asc, desc, eq, inArray, isNull, like, lt, or, sql } from "drizzle-orm";
import { db } from "@lux/core/db";
import { products, productVariants, orders, orderItems, orderEvents, users } from "@lux/core/db/schema";
import { ALL_STATUSES } from "@lux/core/orders";
import { field, listParams, requireRole, type AppEnv } from "../lib";

const PRODUCTS_PAGE = 20;
const ORDERS_PAGE = 25;
const CUSTOMERS_PAGE = 25;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
type FormValue = ReturnType<FormData["get"]>;

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};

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

export const admin = new Hono<AppEnv>()
  .use(requireRole("admin"))

  .get("/stats", async (c) => {
    const [[counts], lowStock, recent] = await Promise.all([
      db
        .select({
          products: sql<number>`(select count(*) from ${products})`,
          orders: sql<number>`(select count(*) from ${orders})`,
          customers: sql<number>`(select count(*) from ${users})`,
          revenue: sql<number>`(select coalesce(sum(${orders.total}), 0) from ${orders} where ${orders.paymentStatus} = 'paid')`,
        })
        .from(sql`(select 1)`),
      db
        .select({ id: products.id, name: products.name, stock: products.stock })
        .from(products)
        .where(and(eq(products.active, true), lt(products.stock, 10)))
        .orderBy(products.stock),
      db.select().from(orders).orderBy(desc(orders.createdAt)).limit(6),
    ]);
    return c.json({ counts, lowStock, recent });
  })

  .get("/products", async (c) => {
    const { q, page } = listParams(c);
    const where = q ? or(like(products.name, contains(q)), like(products.slug, contains(q))) : undefined;
    const [total, rows] = await Promise.all([
      db.$count(products, where),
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
        })
        .from(products)
        .where(where)
        .orderBy(asc(products.id))
        .limit(PRODUCTS_PAGE)
        .offset((page - 1) * PRODUCTS_PAGE),
    ]);
    return c.json({ total, page, pageSize: PRODUCTS_PAGE, rows });
  })

  .get("/products/:id", async (c) => {
    const id = Number(c.req.param("id"));
    const [product] = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (!product) return c.json({ error: "Not found" }, 404);
    const variants = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, id))
      .orderBy(asc(productVariants.sortOrder));
    return c.json({ product, variants });
  })

  // Create (no id) or update (with id). Returns field errors inline.
  .post("/products", async (c) => {
    const form = await c.req.formData();
    const idRaw = field(form, "id");
    const id = idRaw ? Number(idRaw) : null;
    const slug = field(form, "slug");
    const name = field(form, "name");
    const price = Number(form.get("price"));
    const mrp = Number(form.get("mrp"));
    const rating = Number(form.get("rating"));
    const reviewCount = Number(form.get("reviewCount"));
    const stock = Number(form.get("stock"));
    const category = field(form, "category") || "skincare";

    const errors: Record<string, string> = {};
    if (!name) errors.name = "Name is required.";
    if (!slug) errors.slug = "Slug is required.";
    else if (!/^[a-z0-9-]+$/.test(slug)) errors.slug = "Use lowercase letters, numbers and hyphens only.";
    if (!["skincare", "haircare", "homecare", "wellness"].includes(category))
      errors.category = "Pick a valid category.";
    if (!Number.isFinite(price) || price < 0) errors.price = "Price must be 0 or more.";
    if (!Number.isFinite(mrp) || mrp < 0) errors.mrp = "MRP must be 0 or more.";
    if (!Number.isFinite(stock) || stock < 0) errors.stock = "Stock must be 0 or more.";
    if (!Number.isFinite(rating) || rating < 0 || rating > 5) errors.rating = "Rating must be between 0 and 5.";
    if (!Number.isFinite(reviewCount) || reviewCount < 0) errors.reviewCount = "Review count must be 0 or more.";
    if (Object.keys(errors).length) return c.json({ errors }, 400);

    const data = {
      slug,
      name,
      category,
      tagline: field(form, "tagline"),
      shortDescription: field(form, "shortDescription"),
      description: lines(form.get("description")),
      highlights: lines(form.get("highlights")),
      ingredients: field(form, "ingredients") || null,
      howToUse: lines(form.get("howToUse")),
      price,
      mrp,
      rating,
      reviewCount,
      stock,
      image: field(form, "image"),
      gallery: lines(form.get("gallery")),
      badges: csv(form.get("badges")),
      featured: form.get("featured") === "on",
      active: form.get("active") === "on",
      updatedAt: new Date(),
    };
    const variants = parseVariants(form.get("variants"));

    let productId = id;
    try {
      if (id) {
        await db.update(products).set(data).where(eq(products.id, id));
      } else {
        const [row] = await db.insert(products).values(data).returning({ id: products.id });
        productId = row!.id;
      }
    } catch {
      return c.json({ errors: { slug: "That slug is already in use." } }, 400);
    }

    await db.batch([
      db.delete(productVariants).where(eq(productVariants.productId, productId!)),
      ...(variants.length
        ? [db.insert(productVariants).values(variants.map((v) => ({ ...v, productId: productId! })))]
        : []),
    ]);
    return c.json({ ok: true, id: productId });
  })

  .delete("/products/:id", async (c) => {
    await db.delete(products).where(eq(products.id, Number(c.req.param("id")))); // cascades variants
    return c.json({ ok: true });
  })

  .get("/orders", async (c) => {
    const { q, page } = listParams(c);
    const where = q
      ? or(like(orders.customerName, contains(q)), like(orders.email, contains(q)), like(orders.phone, contains(q)))
      : undefined;
    const [total, rows] = await Promise.all([
      db.$count(orders, where),
      db
        .select()
        .from(orders)
        .where(where)
        .orderBy(desc(orders.createdAt))
        .limit(ORDERS_PAGE)
        .offset((page - 1) * ORDERS_PAGE),
    ]);
    const ids = rows.map((o) => o.id);
    const counts = ids.length
      ? await db
          .select({ orderId: orderItems.orderId, qty: sql<number>`sum(${orderItems.qty})` })
          .from(orderItems)
          .where(inArray(orderItems.orderId, ids))
          .groupBy(orderItems.orderId)
      : [];
    const qtyBy = new Map(counts.map((r) => [r.orderId, Number(r.qty)]));
    return c.json({
      total,
      page,
      pageSize: ORDERS_PAGE,
      rows: rows.map((o) => ({ ...o, itemCount: qtyBy.get(o.id) ?? 0 })),
    });
  })

  .get("/orders/:id", async (c) => {
    const id = Number(c.req.param("id"));
    const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!order) return c.json({ error: "Not found" }, 404);
    const [items, events] = await Promise.all([
      db.select().from(orderItems).where(eq(orderItems.orderId, id)),
      db.select().from(orderEvents).where(eq(orderEvents.orderId, id)).orderBy(asc(orderEvents.createdAt)),
    ]);
    return c.json({ order, items, events });
  })

  .post("/orders/:id/status", async (c) => {
    const id = Number(c.req.param("id"));
    const form = await c.req.formData();
    const status = field(form, "status");
    if (!ALL_STATUSES.includes(status)) return c.json({ error: "Invalid status." }, 400);
    const note = field(form, "note").slice(0, 500) || null;
    const courier = field(form, "courier").slice(0, 120) || null;
    const trackingNumber = field(form, "trackingNumber").slice(0, 120) || null;

    await db.batch([
      db.update(orders).set({ status, courier, trackingNumber }).where(eq(orders.id, id)),
      db.insert(orderEvents).values({ orderId: id, status, note }),
    ]);
    return c.json({ ok: true });
  })

  .get("/customers", async (c) => {
    const { q, page } = listParams(c);
    const where = q
      ? or(like(users.name, contains(q)), like(users.email, contains(q)), like(users.phone, contains(q)))
      : undefined;
    const [total, guestOrders, people] = await Promise.all([
      db.$count(users, where),
      db.$count(orders, isNull(orders.userId)),
      db
        .select({ id: users.id, name: users.name, email: users.email, phone: users.phone, createdAt: users.createdAt })
        .from(users)
        .where(where)
        .orderBy(desc(users.createdAt))
        .limit(CUSTOMERS_PAGE)
        .offset((page - 1) * CUSTOMERS_PAGE),
    ]);
    // Order stats only for the customers shown on this page.
    const ids = people.map((u) => u.id);
    const stats = ids.length
      ? await db
          .select({
            userId: orders.userId,
            count: sql<number>`count(*)`,
            spent: sql<number>`coalesce(sum(case when ${orders.paymentStatus} = 'paid' then ${orders.total} else 0 end), 0)`,
          })
          .from(orders)
          .where(inArray(orders.userId, ids))
          .groupBy(orders.userId)
      : [];
    const statBy = new Map(stats.map((s) => [s.userId, { count: Number(s.count), spent: Number(s.spent) }]));
    return c.json({
      total,
      page,
      pageSize: CUSTOMERS_PAGE,
      guestOrders,
      rows: people.map((u) => ({ ...u, ...(statBy.get(u.id) ?? { count: 0, spent: 0 }) })),
    });
  })

  // Multipart image upload → R2. Returns the public URL to store on the product.
  .post("/upload", async (c) => {
    const form = await c.req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return c.json({ error: "No file uploaded." }, 400);
    const ext = IMAGE_TYPES[file.type];
    if (!ext) return c.json({ error: "Only JPEG, PNG, WebP, AVIF or GIF images are allowed." }, 400);
    if (file.size > MAX_UPLOAD_BYTES) return c.json({ error: "Image must be 5 MB or smaller." }, 400);

    const key = `products/${crypto.randomUUID()}.${ext}`;
    await c.env.MEDIA.put(key, await file.arrayBuffer(), {
      httpMetadata: { contentType: file.type, cacheControl: "public, max-age=31536000, immutable" },
    });
    return c.json({ url: `${c.env.R2_PUBLIC_URL.replace(/\/+$/, "")}/${key}` }, 201);
  });
