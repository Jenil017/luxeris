import {
  pgTable,
  serial,
  text,
  integer,
  varchar,
  timestamp,
  boolean,
  real,
  jsonb,
} from "drizzle-orm/pg-core";

/* ----------------------------- Customers ----------------------------- */
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  phone: varchar("phone", { length: 20 }),
  // Default true so pre-existing accounts aren't locked out; new accounts are
  // only created after email OTP verification.
  emailVerified: boolean("email_verified").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Pending signups awaiting email OTP. Holds the would-be account (password
// already hashed) until the code is confirmed, then a real user is created.
export const emailVerifications = pgTable("email_verifications", {
  email: text("email").primaryKey(),
  otpHash: text("otp_hash").notNull(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  phone: varchar("phone", { length: 20 }),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Registry of active customer sessions (one row per issued token id) powering
// the "your devices" list. Revoking deletes the row and denylists the jti.
export const sessions = pgTable("sessions", {
  jti: text("jti").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  userAgent: text("user_agent"),
  ip: varchar("ip", { length: 64 }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

// Single-use password-reset tokens (only the hash is stored).
export const passwordResets = pgTable("password_resets", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const addresses = pgTable("addresses", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  phone: varchar("phone", { length: 20 }).notNull(),
  address: text("address").notNull(),
  city: text("city").notNull(),
  state: text("state").notNull(),
  pincode: varchar("pincode", { length: 10 }).notNull(),
  isDefault: boolean("is_default").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/* ------------------------------ Products ----------------------------- */
export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  category: varchar("category", { length: 20 }).notNull(), // skincare | haircare | homecare | wellness
  tagline: text("tagline").notNull().default(""),
  shortDescription: text("short_description").notNull().default(""),
  description: jsonb("description").$type<string[]>().notNull().default([]),
  highlights: jsonb("highlights").$type<string[]>().notNull().default([]),
  ingredients: text("ingredients"),
  howToUse: jsonb("how_to_use").$type<string[]>().notNull().default([]),
  price: integer("price").notNull(),
  mrp: integer("mrp").notNull(),
  rating: real("rating").notNull().default(0),
  reviewCount: integer("review_count").notNull().default(0),
  stock: integer("stock").notNull().default(0),
  image: text("image").notNull().default(""),
  gallery: jsonb("gallery").$type<string[]>().notNull().default([]),
  badges: jsonb("badges").$type<string[]>().notNull().default([]),
  featured: boolean("featured").notNull().default(false),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const productVariants = pgTable("product_variants", {
  id: serial("id").primaryKey(),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  variantKey: varchar("variant_key", { length: 40 }).notNull(),
  label: text("label").notNull(),
  price: integer("price").notNull(),
  mrp: integer("mrp").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

/* ------------------------------- Orders ------------------------------ */
// All money columns are whole rupees (INR), stored as integers.
export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  // Fulfillment status: confirmed | packed | shipped | out_for_delivery | delivered | cancelled
  status: varchar("status", { length: 24 }).notNull().default("confirmed"),
  paymentMethod: varchar("payment_method", { length: 20 }).notNull(), // cashfree | cod
  paymentStatus: varchar("payment_status", { length: 20 })
    .notNull()
    .default("pending"), // paid | pending
  courier: text("courier"),
  trackingNumber: text("tracking_number"),

  customerName: text("customer_name").notNull(),
  email: text("email").notNull(),
  phone: varchar("phone", { length: 20 }).notNull(),
  address: text("address").notNull(),
  city: text("city").notNull(),
  state: text("state").notNull(),
  pincode: varchar("pincode", { length: 10 }).notNull(),

  subtotal: integer("subtotal").notNull(),
  discount: integer("discount").notNull().default(0),
  shipping: integer("shipping").notNull().default(0),
  total: integer("total").notNull(),
  couponCode: text("coupon_code"),

  // Unique so one gateway payment can never back two orders (idempotency
  // backstop for the app-level check in /api/orders). NULL for COD; Postgres
  // treats NULLs as distinct, so multiple COD orders are fine.
  gatewayOrderId: text("gateway_order_id").unique(),
  gatewayPaymentId: text("gateway_payment_id"),

  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const orderItems = pgTable("order_items", {
  id: serial("id").primaryKey(),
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
export const orderEvents = pgTable("order_events", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  status: varchar("status", { length: 24 }).notNull(),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Denylist of logged-out / revoked session tokens (by JWT id). A row lives only
// until the token would have expired anyway. Run `npm run db:push` to create it.
export const revokedSessions = pgTable("revoked_sessions", {
  jti: text("jti").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

// Stash of a started-but-not-yet-confirmed Cashfree checkout, keyed by the
// Cashfree order id. Lets the payment webhook (and the browser return) build the
// real order from server-trusted data even if the customer's tab closes right
// after paying. Rows are marked "consumed" on success. Run `npm run db:push`.
export const paymentIntents = pgTable("payment_intents", {
  cfOrderId: text("cf_order_id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  amount: integer("amount").notNull(), // INR total we charged, for cross-check
  payload: jsonb("payload").notNull(), // { customer, priced } — server-built
  status: varchar("status", { length: 16 }).notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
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
