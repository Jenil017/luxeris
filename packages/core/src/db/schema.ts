import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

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

// Registry of active customer sessions (one row per issued token id) powering
// the "your devices" list. Revoking deletes the row and denylists the jti.
export const sessions = sqliteTable("sessions", {
  jti: text("jti").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  userAgent: text("user_agent"),
  ip: text("ip"),
  createdAt: createdAt(),
  expiresAt: ts("expires_at").notNull(),
});

// Single-use password-reset tokens (only the hash is stored).
export const passwordResets = sqliteTable("password_resets", {
  id: id(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  expiresAt: ts("expires_at").notNull(),
  createdAt: createdAt(),
});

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
});

/* ------------------------------ Products ----------------------------- */
export const products = sqliteTable("products", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  category: text("category").notNull(), // skincare | haircare | homecare | wellness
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
  stock: integer("stock").notNull().default(0),
  image: text("image").notNull().default(""),
  gallery: jsonList("gallery"),
  badges: jsonList("badges"),
  featured: bool("featured").notNull().default(false),
  active: bool("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: ts("updated_at")
    .notNull()
    .$defaultFn(() => new Date()),
});

export const productVariants = sqliteTable("product_variants", {
  id: id(),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  variantKey: text("variant_key").notNull(),
  label: text("label").notNull(),
  price: integer("price").notNull(),
  mrp: integer("mrp").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

/* ------------------------------- Orders ------------------------------ */
// All money columns are whole rupees (INR), stored as integers.
export const orders = sqliteTable("orders", {
  id: id(),
  userId: integer("user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  // Fulfillment status: confirmed | packed | shipped | out_for_delivery | delivered | cancelled
  status: text("status").notNull().default("confirmed"),
  paymentMethod: text("payment_method").notNull(), // cashfree | cod
  paymentStatus: text("payment_status").notNull().default("pending"), // paid | pending
  courier: text("courier"),
  trackingNumber: text("tracking_number"),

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
});

export const orderItems = sqliteTable("order_items", {
  id: id(),
  orderId: integer("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  variantLabel: text("variant_label"),
  price: integer("price").notNull(), // unit price in INR
  qty: integer("qty").notNull(),
});

// Status-change history — drives the customer-facing tracking timeline.
export const orderEvents = sqliteTable("order_events", {
  id: id(),
  orderId: integer("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  status: text("status").notNull(),
  note: text("note"),
  createdAt: createdAt(),
});

// Denylist of logged-out / revoked session tokens (by JWT id). A row lives only
// until the token would have expired anyway.
export const revokedSessions = sqliteTable("revoked_sessions", {
  jti: text("jti").primaryKey(),
  expiresAt: ts("expires_at").notNull(),
});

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
});

export type User = typeof users.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
export type Address = typeof addresses.$inferSelect;
export type ProductRow = typeof products.$inferSelect;
export type ProductVariantRow = typeof productVariants.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;
export type OrderItem = typeof orderItems.$inferSelect;
export type OrderEvent = typeof orderEvents.$inferSelect;
export type PaymentIntent = typeof paymentIntents.$inferSelect;
