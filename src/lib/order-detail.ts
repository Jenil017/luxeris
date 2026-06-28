// Server-only fetch of a full order + its items + status timeline. Shared by the
// customer order-details page and the public track-order lookup. Each caller
// decides which fields to expose — the guest lookup deliberately omits the
// address/phone, while the authorized account page can show everything.
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { orders, orderItems, orderEvents } from "@/lib/db/schema";

export async function getOrderWithDetail(id: number) {
  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);
  if (!order) return null;

  const [items, events] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, id)),
    db
      .select()
      .from(orderEvents)
      .where(eq(orderEvents.orderId, id))
      .orderBy(asc(orderEvents.createdAt)),
  ]);

  return { order, items, events };
}
