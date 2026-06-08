import { NextResponse, after } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { orders, orderItems, orderEvents } from "@/lib/db/schema";
import { priceOrder } from "@/lib/pricing";
import { orderNumber } from "@/lib/orders";
import {
  cashfreeConfigured,
  getCashfreeOrder,
  getCashfreePaymentId,
} from "@/lib/cashfree";
import { sendOrderConfirmation } from "@/lib/email";
import { getCurrentUserId } from "@/lib/session";
import { isSameOrigin } from "@/lib/origin";
import { rateLimit, clientIp } from "@/lib/rate-limit";

const bodySchema = z.object({
  customer: z.object({
    fullName: z
      .string()
      .min(1)
      .max(120)
      .refine((v) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()), {
        message: "Name cannot be an email address",
      }),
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
  paymentMethod: z.enum(["cod", "cashfree"]),
  couponCode: z.string().max(40).optional(),
  cashfree: z.object({ orderId: z.string().min(1) }).optional(),
});

export async function POST(request: Request) {
  // Only our own storefront may place orders — block cross-origin / scripted abuse.
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Throttle per client to curb mass fake-order (COD) spam.
  const limit = rateLimit(`orders:${clientIp(request.headers)}`, {
    limit: 10,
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
      { error: "Invalid order", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const { customer, items, paymentMethod, couponCode, cashfree } = parsed.data;

  // Must be a signed-in customer to place an order (no guest checkout).
  const userId = await getCurrentUserId();
  if (userId === null) {
    return NextResponse.json(
      { error: "Please sign in to place your order." },
      { status: 401 },
    );
  }

  // Authoritative pricing from the catalog.
  const priced = await priceOrder(items, couponCode);
  if ("error" in priced) {
    return NextResponse.json({ error: priced.error }, { status: 400 });
  }

  // Payment handling. Fulfillment status always starts at "confirmed";
  // paymentStatus tracks paid vs pending (COD) separately.
  let paymentStatus = "pending";
  const status = "confirmed";
  let gatewayOrderId: string | null = null;
  let gatewayPaymentId: string | null = null;

  if (paymentMethod === "cashfree") {
    if (cashfreeConfigured()) {
      if (!cashfree?.orderId) {
        return NextResponse.json(
          { error: "Missing payment reference" },
          { status: 400 },
        );
      }
      try {
        const cf = await getCashfreeOrder(cashfree.orderId);
        if (cf.order_status !== "PAID") {
          return NextResponse.json(
            { error: "Payment not completed" },
            { status: 400 },
          );
        }
        // Guard against amount tampering.
        if (Math.round(cf.order_amount) !== priced.total) {
          return NextResponse.json(
            { error: "Payment amount mismatch" },
            { status: 400 },
          );
        }
      } catch (err) {
        console.error("Cashfree verification error:", err);
        return NextResponse.json(
          { error: "Could not verify payment" },
          { status: 502 },
        );
      }
      gatewayOrderId = cashfree.orderId;
      gatewayPaymentId = await getCashfreePaymentId(cashfree.orderId);
    }
    // Demo mode (no keys) or verified: mark paid.
    paymentStatus = "paid";
  }

  try {
    const [order] = await db
      .insert(orders)
      .values({
        userId,
        status,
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
        gatewayOrderId,
        gatewayPaymentId,
      })
      .returning({ id: orders.id });

    await db.insert(orderItems).values(
      priced.lines.map((l) => ({
        orderId: order.id,
        slug: l.slug,
        name: l.name,
        variantLabel: l.variantLabel,
        price: l.price,
        qty: l.qty,
      })),
    );

    // First tracking event.
    await db.insert(orderEvents).values({
      orderId: order.id,
      status: "confirmed",
      note: "Order placed",
    });

    const number = orderNumber(order.id);

    // Send the confirmation email after the response (non-blocking).
    after(() =>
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

    return NextResponse.json({ number, total: priced.total });
  } catch (err) {
    console.error("Order persistence failed:", err);
    return NextResponse.json(
      { error: "Could not save your order. Please contact support." },
      { status: 500 },
    );
  }
}
