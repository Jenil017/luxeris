"use server";

import { headers } from "next/headers";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { orders, orderItems, orderEvents } from "@/lib/db/schema";
import { getCurrentUserId } from "@/lib/session";
import { orderIdFromNumber, orderNumber } from "@/lib/orders";
import { rateLimit, clientIp } from "@/lib/rate-limit";

export interface TrackedOrder {
  number: number;
  total: number;
  status: string;
  createdAt: Date | string;
  courier: string | null;
  trackingNumber: string | null;
  items: { id: number; name: string; variantLabel: string | null; qty: number }[];
  events: { status: string; note: string | null; createdAt: Date | string }[];
}

export type TrackState = { error?: string; result?: TrackedOrder } | null;

// One uniform failure message so order numbers can't be enumerated via
// differential responses (bad number vs. no order vs. wrong email).
const GENERIC_ERR =
  "We couldn't find an order matching those details. Please check the order number and the email used to place it.";

export async function trackOrder(
  _prev: TrackState,
  formData: FormData,
): Promise<TrackState> {
  // Throttle per client — the lookup needs order# + email, but stay unbruteable.
  const limit = rateLimit(`track-order:${clientIp(await headers())}`, {
    limit: 8,
    windowMs: 10 * 60 * 1000,
  });
  if (!limit.ok) {
    return {
      error: "Too many attempts. Please wait a few minutes and try again.",
    };
  }

  // Server-side input caps (client attrs are bypassable).
  const orderParam = String(formData.get("order") || "")
    .trim()
    .slice(0, 40);
  const emailParam = String(formData.get("email") || "")
    .trim()
    .slice(0, 160)
    .toLowerCase();
  if (!orderParam || !emailParam) return { error: GENERIC_ERR };

  const id = orderIdFromNumber(orderParam);
  if (!id) return { error: GENERIC_ERR };

  const [o] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  if (!o) return { error: GENERIC_ERR };

  // Authorize: either the signed-in owner, or a matching order email.
  const userId = await getCurrentUserId();
  const owns = !!userId && o.userId === userId;
  const emailOk = emailParam === o.email.toLowerCase();
  if (!owns && !emailOk) return { error: GENERIC_ERR };

  const [items, events] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, id)),
    db
      .select()
      .from(orderEvents)
      .where(eq(orderEvents.orderId, id))
      .orderBy(asc(orderEvents.createdAt)),
  ]);

  // Return only the fields the tracker UI needs (no address/phone over the wire).
  return {
    result: {
      number: orderNumber(o.id),
      total: o.total,
      status: o.status,
      createdAt: o.createdAt,
      courier: o.courier,
      trackingNumber: o.trackingNumber,
      items: items.map((i) => ({
        id: i.id,
        name: i.name,
        variantLabel: i.variantLabel,
        qty: i.qty,
      })),
      events: events.map((e) => ({
        status: e.status,
        note: e.note,
        createdAt: e.createdAt,
      })),
    },
  };
}
