import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { paymentIntents } from "@/lib/db/schema";
import { priceOrder } from "@/lib/pricing";
import {
  cashfreeConfigured,
  cashfreeMode,
  createCashfreeOrder,
} from "@/lib/cashfree";
import { SITE } from "@/lib/site";
import { isSameOrigin } from "@/lib/origin";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { getCurrentUserId } from "@/lib/session";

const bodySchema = z.object({
  customer: z.object({
    fullName: z.string().min(1).max(120),
    email: z.string().email().max(160),
    phone: z.string().regex(/^[6-9]\d{9}$/),
    address: z.string().min(1).max(300),
    city: z.string().min(1).max(80),
    state: z.string().min(1).max(80),
    pincode: z.string().regex(/^\d{6}$/),
  }),
  items: z
    .array(
      z.object({
        slug: z.string().min(1),
        variantId: z.string().optional(),
        qty: z.number().int().min(1).max(99),
      }),
    )
    .min(1),
  couponCode: z.string().max(40).optional(),
});

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const limit = rateLimit(`cashfree-order:${clientIp(request.headers)}`, {
    limit: 15,
    windowMs: 5 * 60 * 1000,
  });
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const { customer, items, couponCode } = parsed.data;

  // Must be a signed-in customer to start a payment.
  const userId = await getCurrentUserId();
  if (userId === null) {
    return NextResponse.json(
      { error: "Please sign in to continue to payment." },
      { status: 401 },
    );
  }

  // Authoritative amount from the catalog (never trust the client).
  const priced = await priceOrder(items, couponCode);
  if ("error" in priced) {
    return NextResponse.json({ error: priced.error }, { status: 400 });
  }

  // Demo mode: no Cashfree credentials yet — client simulates a paid order
  // (handled inline by /api/orders in non-production). No stash needed.
  if (!cashfreeConfigured()) {
    return NextResponse.json({ demo: true, amount: priced.total });
  }

  const cfOrderId = "ORD" + randomUUID().replace(/-/g, "").slice(0, 16);

  // Stash the server-built checkout BEFORE taking payment, so the webhook (or
  // the browser return) can create the order from trusted data even if the
  // customer's tab closes. If the stash fails, we must not take a payment.
  try {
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
  } catch (err) {
    console.error("Could not stash checkout (run `npm run db:push`?):", err);
    return NextResponse.json(
      { error: "Could not start payment. Please try again." },
      { status: 500 },
    );
  }

  try {
    const order = await createCashfreeOrder({
      orderId: cfOrderId,
      amount: priced.total,
      customer: {
        name: customer.fullName,
        email: customer.email,
        phone: customer.phone,
      },
      returnUrl: `${SITE.url}/order-confirmation`,
    });

    return NextResponse.json({
      paymentSessionId: order.payment_session_id,
      cfOrderId,
      mode: cashfreeMode(),
    });
  } catch (err) {
    console.error("Cashfree order error:", err);
    return NextResponse.json(
      { error: "Could not start payment. Please try again." },
      { status: 502 },
    );
  }
}
