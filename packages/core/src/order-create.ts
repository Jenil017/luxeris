// Shared, idempotent finalizer for paid Cashfree orders. Called from BOTH the
// browser-return path (POST /orders) AND the payment webhook (POST /webhooks/
// cashfree), so an order is recorded exactly once even if the customer closes
// the tab after paying. The first caller creates the order; the second is a
// no-op that returns the same order number.
import { waitUntil } from "cloudflare:workers";
import { and, count, eq, sql } from "drizzle-orm";
import { db } from "./db";
import { addresses, orders, orderItems, orderEvents, paymentIntents, type NewOrder } from "./db/schema";
import { cashfreeConfigured, getCashfreeOrder, getCashfreePaymentId } from "./cashfree";
import { orderNumber } from "./orders";
import { sendOrderConfirmation } from "./email";
import { getStore } from "./settings";
import { notifyOrderPlaced } from "./notify";
import { alertLowStock, takeStock } from "./stock";
import type { PricedLine } from "./pricing";

/**
 * Payment methods this customer may use. Checkout shows them; the API enforces
 * them. The COD order-size cap is checked against the total (`codWithinLimit`).
 */
export async function paymentOptions(userId: number): Promise<{ online: boolean; cod: boolean }> {
  // Outside production, online checkout runs in demo mode without gateway keys.
  const online = cashfreeConfigured() || process.env.ENVIRONMENT !== "production";
  const store = await getStore();
  if (!store.codEnabled) return { online, cod: false };
  if (!store.codRtoBlockAfter) return { online, cod: true };
  const [{ returned }] = await db
    .select({ returned: count() })
    .from(orders)
    .where(and(eq(orders.userId, userId), eq(orders.status, "rto")));
  return { online, cod: returned < store.codRtoBlockAfter };
}

/**
 * The order row, its items, the first timeline event and the stock draw in ONE
 * batch, which libSQL runs as one transaction: a failure leaves nothing behind,
 * never an order without items. Returns the new order's id.
 */
export async function insertOrder(values: NewOrder, lines: PricedLine[], actor: string): Promise<number> {
  // The statements after the INSERT need its id. max(id) is this order's: the
  // batch holds the write lock from that INSERT until it commits.
  const orderId = sql`(select max("orders"."id") from "orders")`;
  const [created] = await db.batch([
    db.insert(orders).values(values).returning({ id: orders.id }),
    db.insert(orderItems).values(
      lines.map((l) => ({
        orderId,
        slug: l.slug,
        name: l.name,
        variantLabel: l.variantLabel,
        variantKey: l.variantKey ?? null,
        price: l.price,
        qty: l.qty,
      })),
    ),
    db.insert(orderEvents).values({ orderId, status: "confirmed", note: "Order placed" }),
    ...takeStock(lines, { orderId, actor }),
  ]);
  if (values.userId) waitUntil(rememberAddress(values.userId, values).catch((err) => console.error("Save address failed:", err)));
  return created[0].id;
}

/** Saves the address an order shipped to as the customer's default, so their next checkout starts filled in. */
async function rememberAddress(userId: number, o: NewOrder): Promise<void> {
  const fields = { name: o.customerName, phone: o.phone, address: o.address, city: o.city, state: o.state, pincode: o.pincode };
  const [same] = await db
    .select({ id: addresses.id })
    .from(addresses)
    .where(and(eq(addresses.userId, userId), eq(addresses.address, o.address), eq(addresses.pincode, o.pincode)))
    .limit(1);
  const clearDefault = db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, userId));
  await db.batch([
    clearDefault,
    same
      ? db.update(addresses).set({ ...fields, isDefault: true }).where(eq(addresses.id, same.id))
      : db.insert(addresses).values({ userId, ...fields, isDefault: true }),
  ]);
}

/** The server-built checkout snapshot stashed when payment is started. */
export interface StoredCheckout {
  customer: {
    fullName: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
  };
  priced: {
    lines: PricedLine[];
    subtotal: number;
    discount: number;
    shipping: number;
    total: number;
    appliedCoupon: string | null;
  };
}

export type FinalizeResult =
  | { ok: true; number: number; created: boolean }
  | { ok: false; error: string; status: number };

export async function finalizeCashfreeOrder(
  cfOrderId: string,
): Promise<FinalizeResult> {
  // Already created? Idempotent — handles the webhook and the browser return
  // racing each other.
  const [existing] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.gatewayOrderId, cfOrderId))
    .limit(1);
  if (existing)
    return { ok: true, number: orderNumber(existing.id), created: false };

  // Look up the checkout we stashed when the payment was started.
  const [intent] = await db
    .select()
    .from(paymentIntents)
    .where(eq(paymentIntents.cfOrderId, cfOrderId))
    .limit(1);
  if (!intent)
    return { ok: false, error: "Unknown payment reference", status: 404 };

  // Authoritatively confirm the payment with Cashfree — never trust the caller.
  let cf;
  try {
    cf = await getCashfreeOrder(cfOrderId);
  } catch (err) {
    console.error("Cashfree verification error:", err);
    return { ok: false, error: "Could not verify payment", status: 502 };
  }
  if (cf.order_status !== "PAID")
    return { ok: false, error: "Payment not completed", status: 402 };

  // Cross-check the amount actually paid against what we charged.
  if (Math.round(cf.order_amount) !== intent.amount) {
    console.error(
      `Cashfree amount mismatch for ${cfOrderId}: paid ${cf.order_amount}, expected ${intent.amount}`,
    );
    return { ok: false, error: "Payment amount mismatch", status: 400 };
  }

  const { customer, priced } = intent.payload as StoredCheckout;
  const gatewayPaymentId = await getCashfreePaymentId(cfOrderId);

  let createdId: number;
  try {
    // Stock is taken even if it ran out mid-payment: the customer has already paid.
    createdId = await insertOrder(
      {
        userId: intent.userId,
        status: "confirmed",
        paymentMethod: "cashfree",
        paymentStatus: "paid",
        customerName: customer.fullName,
        email: customer.email,
        phone: customer.phone,
        address: customer.address,
        city: customer.city,
        state: customer.state,
        pincode: customer.pincode,
        subtotal: priced.subtotal,
        discount: priced.discount,
        shipping: priced.shipping,
        total: priced.total,
        couponCode: priced.appliedCoupon,
        gatewayOrderId: cfOrderId,
        gatewayPaymentId,
      },
      priced.lines,
      `customer:${intent.userId}`,
    );
  } catch (err) {
    // UNIQUE(gateway_order_id) race: the other path created it first (the whole
    // batch rolled back here, so nothing half-written). Return that order.
    const [again] = await db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.gatewayOrderId, cfOrderId))
      .limit(1);
    if (again)
      return { ok: true, number: orderNumber(again.id), created: false };
    console.error("Order persistence failed:", err);
    return { ok: false, error: "Could not save your order", status: 500 };
  }

  // Mark the stash consumed (best-effort).
  try {
    await db
      .update(paymentIntents)
      .set({ status: "consumed" })
      .where(eq(paymentIntents.cfOrderId, cfOrderId));
  } catch {
    /* non-fatal */
  }

  const number = orderNumber(createdId);
  waitUntil(alertLowStock(priced.lines));
  waitUntil(
    notifyOrderPlaced({ id: createdId, total: priced.total, paymentMethod: "cashfree", customerName: customer.fullName, city: customer.city }),
  );
  // Send the confirmation email after the response (only on fresh creation, so
  // it's never sent twice when the webhook and the return both fire).
  waitUntil(
    sendOrderConfirmation({
      orderNo: String(number),
      email: customer.email,
      customerName: customer.fullName,
      paymentMethod: "cashfree",
      subtotal: priced.subtotal,
      discount: priced.discount,
      shipping: priced.shipping,
      total: priced.total,
      couponCode: priced.appliedCoupon,
      lines: priced.lines,
    }),
  );

  return { ok: true, number, created: true };
}
