import { Hono } from "hono";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@lux/core/db";
import { paymentIntents } from "@lux/core/db/schema";
import { priceOrder } from "@lux/core/pricing";
import { orderIdFromNumber, orderNumber } from "@lux/core/orders";
import { cashfreeConfigured, cashfreeMode, createCashfreeOrder, getCashfreePayments, verifyCashfreeWebhook } from "@lux/core/cashfree";
import { finalizeCashfreeOrder, insertOrder, paymentOptions } from "@lux/core/order-create";
import { getOrderWithDetail } from "@lux/core/order-detail";
import { sendOrderConfirmation } from "@lux/core/email";
import { notifyOrderPlaced } from "@lux/core/notify";
import { getStore } from "@lux/core/settings";
import { codWithinLimit } from "@lux/core/store";
import { alertLowStock } from "@lux/core/stock";
import { getCurrentUserId } from "@lux/core/session";
import { SITE } from "@lux/core/site";
import { bearer, EMAIL_RE, PHONE_RE, PINCODE_RE, readJson, throttle, type AppEnv } from "../lib";

const customerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .refine((v) => !EMAIL_RE.test(v), { message: "Name cannot be an email address" }),
  email: z.email().max(160),
  phone: z.string().regex(PHONE_RE),
  address: z.string().trim().min(1).max(300),
  city: z.string().trim().min(1).max(80),
  state: z.string().trim().min(1).max(80),
  pincode: z.string().regex(PINCODE_RE),
});

const checkoutSchema = z.object({
  customer: customerSchema,
  items: z
    .array(
      z.object({
        slug: z.string().min(1).max(120),
        variantId: z.string().max(40).optional(),
        qty: z.number().int().min(1).max(99),
      }),
    )
    .min(1)
    .max(50),
  couponCode: z.string().max(40).optional(),
});

const orderSchema = checkoutSchema.extend({
  paymentMethod: z.enum(["cod", "cashfree"]),
  cashfree: z.object({ orderId: z.string().min(1).max(64) }).optional(),
});

// One uniform failure message so order numbers can't be enumerated via
// differential responses (bad number vs. no order vs. wrong email).
const TRACK_ERR =
  "We couldn't find an order matching those details. Please check the order number and the email used to place it.";

export const checkout = new Hono<AppEnv>()
  .post("/cashfree/order", async (c) => {
    const throttled = await throttle(c, "cashfree-order", "standard");
    if (throttled) return c.json({ error: throttled }, 429);

    const parsed = checkoutSchema.safeParse(await readJson(c.req.raw));
    if (!parsed.success) return c.json({ error: "Invalid request" }, 400);
    const { customer, items, couponCode } = parsed.data;

    const userId = await getCurrentUserId(bearer(c));
    if (userId === null) return c.json({ error: "Please sign in to continue to payment." }, 401);

    // Authoritative amount from the catalog (never trust the client).
    const priced = await priceOrder(items, couponCode);
    if ("error" in priced) return c.json({ error: priced.error }, 400);

    // Demo mode: no Cashfree credentials — client simulates a paid order
    // (handled by POST /orders outside production).
    if (!cashfreeConfigured()) return c.json({ demo: true, amount: priced.total });

    const cfOrderId = "ORD" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);

    // Stash the server-built checkout BEFORE taking payment, so the webhook (or
    // the browser return) can create the order from trusted data even if the
    // customer's tab closes. If the stash fails, we must not take a payment.
    await db.insert(paymentIntents).values({
      cfOrderId,
      userId,
      amount: priced.total,
      payload: {
        customer,
        priced: {
          lines: priced.lines,
          subtotal: priced.subtotal,
          discount: priced.discount,
          shipping: priced.shipping,
          total: priced.total,
          appliedCoupon: priced.appliedCoupon,
        },
      },
    });

    try {
      const order = await createCashfreeOrder({
        orderId: cfOrderId,
        amount: priced.total,
        customer: { name: customer.fullName, email: customer.email, phone: customer.phone },
        // Cashfree fills {order_id}; the page then verifies with the API (never trusts the redirect).
        returnUrl: `${SITE.url}/order-confirmation?cf={order_id}`,
      });
      return c.json({ paymentSessionId: order.payment_session_id, cfOrderId, mode: cashfreeMode() });
    } catch (err) {
      console.error("Cashfree order error:", err);
      return c.json({ error: "Could not start payment. Please try again." }, 502);
    }
  })

  // Where a Cashfree payment stands, asked after the checkout window closes and
  // polled by the confirmation page. Never trusts the browser's result (Cashfree's
  // own advice): asks Cashfree, and creates the order if it is paid and the
  // webhook hasn't yet. PENDING (slow UPI, bank delay) is not final: ask again.
  .get("/cashfree/orders/:cfOrderId", async (c) => {
    const throttled = await throttle(c, "cashfree-status", "standard");
    if (throttled) return c.json({ error: throttled }, 429);
    const userId = await getCurrentUserId(bearer(c));
    if (userId === null) return c.json({ error: "Please sign in to see this payment." }, 401);

    // Only the customer who started the payment may ask about it.
    const cfOrderId = c.req.param("cfOrderId");
    const [intent] = /^ORD[0-9a-f]{16}$/.test(cfOrderId)
      ? await db.select({ userId: paymentIntents.userId }).from(paymentIntents).where(eq(paymentIntents.cfOrderId, cfOrderId)).limit(1)
      : [];
    if (!intent || intent.userId !== userId) return c.json({ error: "We couldn't find this payment." }, 404);

    const result = await finalizeCashfreeOrder(cfOrderId);
    if (result.ok) return c.json({ state: "paid" as const, number: result.number });
    // Cashfree unreachable: unknown yet, ask again. Paid but mismatched: a person checks it.
    if (result.status >= 500) return c.json({ state: "pending" as const });
    if (result.status !== 402) return c.json({ state: "review" as const });

    // Not paid (yet). A PENDING attempt may still succeed; anything else did not.
    const payments = await getCashfreePayments(cfOrderId);
    const pending = payments === null || payments.some((p) => p.payment_status === "PENDING");
    return c.json({ state: pending ? ("pending" as const) : ("failed" as const) });
  })

  .post("/orders", async (c) => {
    const throttled = await throttle(c, "orders", "standard");
    if (throttled) return c.json({ error: throttled }, 429);

    const parsed = orderSchema.safeParse(await readJson(c.req.raw));
    if (!parsed.success) return c.json({ error: "Invalid order" }, 400);
    const { customer, items, paymentMethod, couponCode, cashfree } = parsed.data;

    const userId = await getCurrentUserId(bearer(c));
    if (userId === null) return c.json({ error: "Please sign in to place your order." }, 401);

    // Paid online order: build it from the server-stashed checkout via the SAME
    // idempotent path the webhook uses, so it is created exactly once.
    if (paymentMethod === "cashfree" && cashfreeConfigured()) {
      if (!cashfree?.orderId) return c.json({ error: "Missing payment reference" }, 400);
      const result = await finalizeCashfreeOrder(cashfree.orderId);
      if (!result.ok) return c.json({ error: result.error }, result.status as 400);
      return c.json({ number: result.number });
    }

    // Cash on Delivery, or non-production demo online checkout (no gateway keys).
    const priced = await priceOrder(items, couponCode);
    if ("error" in priced) return c.json({ error: priced.error }, 400);

    let paymentStatus = "pending";
    if (paymentMethod === "cod") {
      const [options, store] = await Promise.all([paymentOptions(userId), getStore()]);
      if (!options.cod || !codWithinLimit(priced.total, store))
        return c.json({ error: "Cash on Delivery isn't available for this order. Please pay online." }, 400);
    } else {
      // Fail CLOSED in production — never mark an unverifiable payment "paid".
      if (process.env.ENVIRONMENT === "production") {
        console.error("Cashfree requested but gateway is not configured in production.");
        return c.json(
          { error: "Online payment is temporarily unavailable. Please try again shortly or choose Cash on Delivery." },
          503,
        );
      }
      paymentStatus = "paid";
    }

    const orderId = await insertOrder(
      {
        userId,
        status: "confirmed",
        paymentMethod,
        paymentStatus,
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
      },
      priced.lines,
      `customer:${userId}`,
    );
    c.executionCtx.waitUntil(alertLowStock(priced.lines));
    c.executionCtx.waitUntil(
      notifyOrderPlaced({ id: orderId, total: priced.total, paymentMethod, customerName: customer.fullName, city: customer.city }),
    );

    const number = orderNumber(orderId);
    c.executionCtx.waitUntil(
      sendOrderConfirmation({
        orderNo: String(number),
        email: customer.email,
        customerName: customer.fullName,
        paymentMethod,
        subtotal: priced.subtotal,
        discount: priced.discount,
        shipping: priced.shipping,
        total: priced.total,
        couponCode: priced.appliedCoupon,
        lines: priced.lines,
      }),
    );
    return c.json({ number, total: priced.total });
  })

  // Public guest lookup: order number + the email used to place it.
  .post("/track", async (c) => {
    const throttled = await throttle(c, "track-order", "standard");
    if (throttled) return c.json({ error: throttled }, 429);

    const form = await c.req.formData();
    const orderParam = String(form.get("order") ?? "").trim().slice(0, 40);
    const emailParam = String(form.get("email") ?? "").trim().slice(0, 160).toLowerCase();
    const id = orderParam && emailParam ? orderIdFromNumber(orderParam) : null;
    const detail = id ? await getOrderWithDetail(id) : null;
    if (!detail) return c.json({ error: TRACK_ERR }, 404);
    const { order: o, items, events } = detail;

    const userId = await getCurrentUserId(bearer(c));
    const owns = !!userId && o.userId === userId;
    if (!owns && emailParam !== o.email.toLowerCase()) return c.json({ error: TRACK_ERR }, 404);

    // Only the fields the tracker UI needs (no address/phone over the wire).
    return c.json({
      result: {
        number: orderNumber(o.id),
        total: o.total,
        status: o.status,
        createdAt: o.createdAt,
        courier: o.courier,
        trackingNumber: o.trackingNumber,
        items: items.map((i) => ({ id: i.id, name: i.name, variantLabel: i.variantLabel, qty: i.qty })),
        events: events.map((e) => ({ status: e.status, note: e.note, createdAt: e.createdAt })),
      },
    });
  })

  // Cashfree → us. Fires when a payment succeeds, independent of the browser.
  .post("/webhooks/cashfree", async (c) => {
    // Raw body is required to verify the signature (must match byte-for-byte).
    const raw = await c.req.text();
    const signature = c.req.header("x-webhook-signature") ?? "";
    const timestamp = c.req.header("x-webhook-timestamp") ?? "";
    if (!verifyCashfreeWebhook(raw, timestamp, signature)) return c.text("invalid signature", 401);

    let body: {
      type?: string;
      data?: { order?: { order_id?: string }; payment?: { payment_status?: string } };
    };
    try {
      body = JSON.parse(raw);
    } catch {
      return c.text("ok");
    }

    const orderId = body?.data?.order?.order_id;
    const isSuccess =
      body?.type === "PAYMENT_SUCCESS_WEBHOOK" || body?.data?.payment?.payment_status === "SUCCESS";
    if (orderId && isSuccess) {
      const result = await finalizeCashfreeOrder(orderId);
      // Only ask Cashfree to retry on genuine transient server errors.
      if (!result.ok && result.status >= 500) return c.text("retry", 500);
    }
    // Acknowledge everything else so Cashfree stops retrying.
    return c.text("ok");
  });
