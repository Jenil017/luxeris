import { sqliteTable, text, integer, real, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { StoreSettings } from "../store";
import type { MasterData } from "../masters";

// SQLite (Turso) has no native boolean / timestamp / json types:
//  - booleans   → integer 0/1 (mode "boolean")
//  - timestamps → integer epoch-ms (mode "timestamp_ms"), surfaced as Date
//  - json       → text (mode "json"), surfaced as the typed value
const id = () => integer("id").primaryKey({ autoIncrement: true });
const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date());
const ts = (name: string) => integer(name, { mode: "timestamp_ms" });
const bool = (name: string) => integer(name, { mode: "boolean" });
const jsonList = (name: string) =>
  text(name, { mode: "json" })
    .$type<string[]>()
    .notNull()
    .$defaultFn(() => []);

/* ----------------------------- Customers ----------------------------- */
export const users = sqliteTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  phone: text("phone"),
  emailVerified: bool("email_verified").notNull().default(true),
  createdAt: createdAt(),
});

// Pending signups awaiting email OTP. Holds the would-be account (password
// already hashed) until the code is confirmed, then a real user is created.
export const emailVerifications = sqliteTable("email_verifications", {
  email: text("email").primaryKey(),
  otpHash: text("otp_hash").notNull(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  phone: text("phone"),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: ts("expires_at").notNull(),
  createdAt: createdAt(),
});

// One row per signed-in device (a refresh-token "family"). The access JWT
// carries its id (`sid`), and every authenticated request re-reads this row, so
// revoking it (logout, "sign out other devices", password reset, replayed
// refresh token) takes effect immediately. Admin sessions have no user row.
export const authSessions = sqliteTable(
  "auth_sessions",
  {
    id: text("id").primaryKey(),
    role: text("role").notNull(), // admin | customer
    userId: integer("user_id").references(() => users.id),
    userAgent: text("user_agent"),
    ip: text("ip"),
    createdAt: createdAt(),
    lastUsedAt: ts("last_used_at").notNull().$defaultFn(() => new Date()),
    expiresAt: ts("expires_at").notNull(), // absolute cap, not extended by refresh
    revokedAt: ts("revoked_at"),
  },
  (t) => [index("auth_sessions_user_idx").on(t.userId, t.revokedAt)],
);

// Refresh tokens, hashed. Rotated on every use: the used row keeps `used_at`,
// so presenting it again is a replay and revokes the whole session.
export const refreshTokens = sqliteTable(
  "refresh_tokens",
  {
    tokenHash: text("token_hash").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => authSessions.id),
    expiresAt: ts("expires_at").notNull(),
    usedAt: ts("used_at"),
    createdAt: createdAt(),
  },
  (t) => [index("refresh_tokens_session_idx").on(t.sessionId)],
);

// Single-use password-reset tokens (only the hash is stored).
export const passwordResets = sqliteTable("password_resets", {
  id: id(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  expiresAt: ts("expires_at").notNull(),
  createdAt: createdAt(),
}, (t) => [index("password_resets_user_idx").on(t.userId), index("password_resets_token_idx").on(t.tokenHash)]);

export const addresses = sqliteTable("addresses", {
  id: id(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  address: text("address").notNull(),
  city: text("city").notNull(),
  state: text("state").notNull(),
  pincode: text("pincode").notNull(),
  isDefault: bool("is_default").notNull().default(false),
  createdAt: createdAt(),
}, (t) => [index("addresses_user_idx").on(t.userId)]);

/* ------------------------------ Products ----------------------------- */
export const products = sqliteTable("products", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  category: text("category").notNull(), // a `category` master key
  // Stock-keeping unit for products sold in one size; variants carry their own.
  sku: text("sku"),
  taxClass: text("tax_class"), // a `tax_class` master key (HSN + GST rate)
  returnable: bool("returnable").notNull().default(false),
  exchangeable: bool("exchangeable").notNull().default(false),
  returnWindowDays: integer("return_window_days").notNull().default(7),
  tagline: text("tagline").notNull().default(""),
  shortDescription: text("short_description").notNull().default(""),
  description: jsonList("description"),
  highlights: jsonList("highlights"),
  ingredients: text("ingredients"),
  howToUse: jsonList("how_to_use"),
  price: integer("price").notNull(),
  mrp: integer("mrp").notNull(),
  rating: real("rating").notNull().default(0),
  reviewCount: integer("review_count").notNull().default(0),
  // Units on hand. With variants it is the sum of their stock (kept in step by
  // stock.ts). May go below 0: orders are never refused for stock (D-11).
  stock: integer("stock").notNull().default(0),
  // Packed weight of one unit, for the courier (Shiprocket charges per 500 g slab).
  weightGrams: integer("weight_grams").notNull().default(300),
  image: text("image").notNull().default(""),
  gallery: jsonList("gallery"),
  badges: jsonList("badges"),
  featured: bool("featured").notNull().default(false),
  active: bool("active").notNull().default(true),
  // Soft delete: a deleted product keeps its row (and slug) for order history.
  deletedAt: ts("deleted_at"),
  createdAt: createdAt(),
  updatedAt: ts("updated_at")
    .notNull()
    .$defaultFn(() => new Date()),
}, (t) => [index("products_category_idx").on(t.category), index("products_active_idx").on(t.active, t.deletedAt), uniqueIndex("products_sku_idx").on(t.sku)]);

export const productVariants = sqliteTable("product_variants", {
  id: id(),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  variantKey: text("variant_key").notNull(),
  label: text("label").notNull(),
  price: integer("price").notNull(),
  mrp: integer("mrp").notNull(),
  sku: text("sku"),
  stock: integer("stock").notNull().default(0),
  sortOrder: integer("sort_order").notNull().default(0),
}, (t) => [index("product_variants_product_idx").on(t.productId), uniqueIndex("product_variants_sku_idx").on(t.sku)]);

// Every stock change, with why. `balance` is the unit's stock right after it.
export const stockMovements = sqliteTable(
  "stock_movements",
  {
    id: id(),
    productId: integer("product_id").notNull(),
    variantId: integer("variant_id"),
    change: integer("change").notNull(),
    balance: integer("balance").notNull(),
    // opening | order | cancel | edit | return | rto | restock | adjust | damage
    reason: text("reason").notNull(),
    orderId: integer("order_id"),
    note: text("note"),
    actor: text("actor").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("stock_movements_product_idx").on(t.productId, t.createdAt), index("stock_movements_order_idx").on(t.orderId)],
);

/* ------------------------------- Orders ------------------------------ */
// All money columns are whole rupees (INR), stored as integers.
export const orders = sqliteTable("orders", {
  id: id(),
  userId: integer("user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  // Fulfillment status: confirmed | packed | shipped | out_for_delivery | delivered | cancelled | rto
  status: text("status").notNull().default("confirmed"),
  paymentMethod: text("payment_method").notNull(), // cashfree | cod
  paymentStatus: text("payment_status").notNull().default("pending"), // paid | pending | refunded
  courier: text("courier"),
  trackingNumber: text("tracking_number"), // the courier AWB when booked through Shiprocket

  // Shiprocket booking, filled step by step so a failed booking resumes where it
  // stopped instead of charging the wallet twice (D-8). All null = manual shipping.
  shipOrderId: text("ship_order_id"), // Shiprocket order id
  shipmentId: text("shipment_id"),
  labelUrl: text("label_url"),
  pickupAt: text("pickup_at"), // as Shiprocket reports it, "YYYY-MM-DD HH:MM:SS" IST
  shipmentStatus: text("shipment_status"), // latest courier status label, e.g. "UNDELIVERED"

  customerName: text("customer_name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
  address: text("address").notNull(),
  city: text("city").notNull(),
  state: text("state").notNull(),
  pincode: text("pincode").notNull(),

  subtotal: integer("subtotal").notNull(),
  discount: integer("discount").notNull().default(0),
  shipping: integer("shipping").notNull().default(0),
  total: integer("total").notNull(),
  couponCode: text("coupon_code"),

  // Unique so one gateway payment can never back two orders (idempotency
  // backstop). NULL for COD; SQLite treats NULLs as distinct.
  gatewayOrderId: text("gateway_order_id").unique(),
  gatewayPaymentId: text("gateway_payment_id"),

  createdAt: createdAt(),
}, (t) => [index("orders_user_idx").on(t.userId), index("orders_status_idx").on(t.status), index("orders_payment_status_idx").on(t.paymentStatus), index("orders_created_idx").on(t.createdAt), index("orders_tracking_idx").on(t.trackingNumber)]);

export const orderItems = sqliteTable("order_items", {
  id: id(),
  orderId: integer("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  variantLabel: text("variant_label"),
  variantKey: text("variant_key"), // which variant's stock it drew from; null = single-size product
  price: integer("price").notNull(), // unit price in INR
  qty: integer("qty").notNull(),
}, (t) => [index("order_items_order_idx").on(t.orderId)]);

// Status-change history — drives the customer-facing tracking timeline.
export const orderEvents = sqliteTable("order_events", {
  id: id(),
  orderId: integer("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  status: text("status").notNull(),
  note: text("note"),
  createdAt: createdAt(),
}, (t) => [index("order_events_order_idx").on(t.orderId, t.createdAt)]);

// Stash of a started-but-not-yet-confirmed Cashfree checkout, keyed by the
// Cashfree order id. Lets the payment webhook (and the browser return) build the
// real order from server-trusted data even if the customer's tab closes right
// after paying. Rows are marked "consumed" on success.
export const paymentIntents = sqliteTable("payment_intents", {
  cfOrderId: text("cf_order_id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  amount: integer("amount").notNull(), // INR total we charged, for cross-check
  payload: text("payload", { mode: "json" }).notNull(), // { customer, priced } — server-built
  status: text("status").notNull().default("pending"),
  createdAt: createdAt(),
}, (t) => [index("payment_intents_user_idx").on(t.userId)]);

/* ---------------------------- Notifications --------------------------- */
// In-app bell rows are the source of truth; web push is a best-effort nudge on
// top (docs/DECISIONS.md D-12). `user_id` is the session subject ("admin").

// One row per browser push endpoint; re-subscribing upserts on the endpoint and
// rebinds it to whoever is signed in.
export const pushSubscriptions = sqliteTable(
  "push_subscriptions",
  {
    id: id(),
    userId: text("user_id").notNull(),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("push_subscriptions_endpoint_idx").on(t.endpoint), index("push_subscriptions_user_idx").on(t.userId)],
);

export const notifications = sqliteTable(
  "notifications",
  {
    id: id(),
    userId: text("user_id").notNull(),
    type: text("type").notNull(), // order_placed | order_cancelled
    title: text("title").notNull(),
    body: text("body"),
    url: text("url"), // deep link, used by the bell row and notificationclick
    readAt: ts("read_at"), // null = unread
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_read_idx").on(t.userId, t.readAt), index("notifications_user_created_idx").on(t.userId, t.createdAt)],
);

// Append-only audit trail of admin changes. No FKs: the log must outlive what it
// describes. Never store secrets here.
export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: id(),
    actor: text("actor").notNull(), // "admin" or customer id
    action: text("action").notNull(), // lower_snake: product_update, order_status, login…
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    summary: text("summary").notNull(),
    before: text("before", { mode: "json" }),
    after: text("after", { mode: "json" }),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_logs_entity_idx").on(t.entityType, t.entityId),
    index("audit_logs_created_idx").on(t.createdAt),
  ],
);

export type User = typeof users.$inferSelect;
export type AuthSession = typeof authSessions.$inferSelect;
export type Address = typeof addresses.$inferSelect;
export type ProductRow = typeof products.$inferSelect;
export type ProductVariantRow = typeof productVariants.$inferSelect;
/* ----------------------------- Analytics ----------------------------- */

// Storefront funnel events (product_view → add_to_cart → checkout_start →
// order_placed). No PII: `sessionId` is a random per-tab id, never a user id.
export const analyticsEvents = sqliteTable("analytics_events", {
  id: id(),
  name: text("name").notNull(),
  sessionId: text("session_id").notNull(),
  path: text("path"),
  slug: text("slug"),
  value: integer("value"), // INR, for cart and order events
  paymentMethod: text("payment_method"), // cod | cashfree, on order_placed
  createdAt: createdAt(),
}, (t) => [index("analytics_events_name_idx").on(t.name, t.createdAt)]);

/* ---------------------------- Configuration --------------------------- */

// Store settings, one row (id = 1). Stored as JSON and merged over
// DEFAULT_STORE on read, so a new setting needs no migration.
export const storeSettings = sqliteTable("store_settings", {
  id: integer("id").primaryKey(),
  data: text("data", { mode: "json" }).$type<Partial<StoreSettings>>().notNull(),
  updatedAt: ts("updated_at")
    .notNull()
    .$defaultFn(() => new Date()),
});

// Admin-managed reference lists (MASTERS registry in `masters.ts`). Rows are
// never deleted, only switched off, because products and orders refer to keys.
export const masters = sqliteTable(
  "masters",
  {
    id: id(),
    kind: text("kind").notNull(),
    key: text("key").notNull(),
    label: text("label").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    active: bool("active").notNull().default(true),
    data: text("data", { mode: "json" }).$type<MasterData>().notNull().$defaultFn(() => ({})),
    createdAt: createdAt(),
    updatedAt: ts("updated_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("masters_kind_key_idx").on(t.kind, t.key), index("masters_kind_sort_idx").on(t.kind, t.active, t.sortOrder)],
);

export type Order = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;
export type OrderItem = typeof orderItems.$inferSelect;
export type OrderEvent = typeof orderEvents.$inferSelect;
export type PaymentIntent = typeof paymentIntents.$inferSelect;
