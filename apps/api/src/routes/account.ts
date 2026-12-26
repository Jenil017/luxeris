import { Hono } from "hono";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@lux/core/db";
import { users, addresses, orders, orderItems, orderEvents } from "@lux/core/db/schema";
import { listSessions, revokeOtherSessions, revokeUserSession } from "@lux/core/session";
import { getOrderWithDetail } from "@lux/core/order-detail";
import { CUSTOMER_CANCELLABLE, orderIdFromNumber } from "@lux/core/orders";
import { returnStock } from "@lux/core/stock";
import { cancelShipOrder, ShiprocketError } from "@lux/core/shiprocket";
import { field, PHONE_RE, PINCODE_RE, requireRole, type AppEnv, type Ctx } from "../lib";

const userIdOf = (c: Ctx) => Number(c.get("session").sub);

async function loadUser(userId: number) {
  const [user] = await db
    .select({ id: users.id, name: users.name, email: users.email, phone: users.phone })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return user;
}

export const account = new Hono<AppEnv>()
  .use(requireRole("customer"))

  // Everything the account dashboard renders, in one round trip.
  .get("/", async (c) => {
    const userId = userIdOf(c);
    const currentSid = c.get("session").sid;
    const [user, sessions, addrs, myOrders] = await Promise.all([
      loadUser(userId),
      listSessions(userId),
      db.select().from(addresses).where(eq(addresses.userId, userId)).orderBy(desc(addresses.isDefault)),
      db.select().from(orders).where(eq(orders.userId, userId)).orderBy(desc(orders.createdAt)),
    ]);
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const ids = myOrders.map((o) => o.id);
    const items = ids.length
      ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ids))
      : [];
    return c.json({
      user,
      addresses: addrs,
      orders: myOrders.map((o) => ({ ...o, items: items.filter((i) => i.orderId === o.id) })),
      sessions: sessions.map((s) => ({ ...s, current: s.id === currentSid })),
    });
  })

  // Checkout prefill: default address, falling back to the profile.
  .get("/checkout", async (c) => {
    const userId = userIdOf(c);
    const user = await loadUser(userId);
    if (!user) return c.json({ error: "Unauthorized" }, 401);
    const [addr] = await db
      .select()
      .from(addresses)
      .where(eq(addresses.userId, userId))
      .orderBy(desc(addresses.isDefault))
      .limit(1);
    return c.json({
      fullName: addr?.name || user.name || "",
      email: user.email || "",
      phone: addr?.phone || user.phone || "",
      address: addr?.address || "",
      city: addr?.city || "",
      state: addr?.state || "",
      pincode: addr?.pincode || "",
    });
  })

  // Ownership-only authorization; 404 (not 403) keeps order numbers unenumerable.
  .get("/orders/:number", async (c) => {
    const id = orderIdFromNumber(c.req.param("number"));
    const detail = id ? await getOrderWithDetail(id) : null;
    if (!detail || detail.order.userId !== userIdOf(c)) return c.json({ error: "Not found" }, 404);
    return c.json(detail);
  })

  // Customer self-cancel before the order ships. The conditional UPDATE is the
  // guard: only one cancel (customer or admin) can win it, so stock returns once.
  .post("/orders/:number/cancel", async (c) => {
    const id = orderIdFromNumber(c.req.param("number"));
    if (!id) return c.json({ error: "Not found" }, 404);
    const [booked] = await db
      .select({ shipOrderId: orders.shipOrderId })
      .from(orders)
      .where(and(eq(orders.id, id), eq(orders.userId, userIdOf(c))))
      .limit(1);
    // A courier is booked: cancel it on Shiprocket first, or it still collects the parcel.
    if (booked?.shipOrderId) {
      try {
        await cancelShipOrder(booked.shipOrderId);
      } catch (err) {
        if (!(err instanceof ShiprocketError)) throw err;
        return c.json({ error: "Your order is already with the courier, so it can't be cancelled here. Message us on WhatsApp for help." }, 409);
      }
    }
    const [won] = await db
      .update(orders)
      .set({ status: "cancelled" })
      .where(
        and(
          eq(orders.id, id),
          eq(orders.userId, userIdOf(c)),
          inArray(orders.status, [...CUSTOMER_CANCELLABLE]),
        ),
      )
      .returning({ paymentMethod: orders.paymentMethod, paymentStatus: orders.paymentStatus });
    if (!won) {
      const [o] = await db
        .select({ userId: orders.userId })
        .from(orders)
        .where(eq(orders.id, id))
        .limit(1);
      if (!o || o.userId !== userIdOf(c)) return c.json({ error: "Not found" }, 404);
      return c.json({ error: "This order has already shipped or been cancelled, so it can't be cancelled here. Message us on WhatsApp for help." }, 409);
    }
    const items = await db
      .select({ slug: orderItems.slug, qty: orderItems.qty })
      .from(orderItems)
      .where(eq(orderItems.orderId, id));
    // ponytail: not in one batch with the status change; if this fails the order
    // is cancelled but unrestocked. Fold into one statement batch if it ever bites.
    await db.batch([
      db.insert(orderEvents).values({ orderId: id, status: "cancelled", note: "Cancelled by the customer" }),
      ...returnStock(items),
    ]);
    const refundDue = won.paymentMethod === "cashfree" && won.paymentStatus === "paid";
    return c.json({ ok: true, refundDue });
  })

  .post("/addresses", async (c) => {
    const userId = userIdOf(c);
    const form = await c.req.formData();
    const data = {
      name: field(form, "name").slice(0, 120),
      phone: field(form, "phone"),
      address: field(form, "address").slice(0, 300),
      city: field(form, "city").slice(0, 80),
      state: field(form, "state").slice(0, 80),
      pincode: field(form, "pincode"),
    };
    if (!data.name || !data.address || !data.city || !data.state)
      return c.json({ error: "Please fill in all address fields." }, 400);
    if (!PHONE_RE.test(data.phone))
      return c.json({ error: "Please enter a valid 10-digit Indian mobile number." }, 400);
    if (!PINCODE_RE.test(data.pincode))
      return c.json({ error: "Please enter a valid 6-digit pincode." }, 400);

    const existing = await db.select({ id: addresses.id }).from(addresses).where(eq(addresses.userId, userId));
    if (existing.length >= 20) return c.json({ error: "Address book is full." }, 400);
    const makeDefault = form.get("isDefault") === "on" || existing.length === 0;
    if (makeDefault) {
      await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, userId));
    }
    await db.insert(addresses).values({ userId, ...data, isDefault: makeDefault });
    return c.json({ ok: true }, 201);
  })

  .delete("/addresses/:id", async (c) => {
    const id = Number(c.req.param("id"));
    await db.delete(addresses).where(and(eq(addresses.id, id), eq(addresses.userId, userIdOf(c))));
    return c.json({ ok: true });
  })

  .post("/addresses/:id/default", async (c) => {
    const userId = userIdOf(c);
    const id = Number(c.req.param("id"));
    await db.batch([
      db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, userId)),
      db.update(addresses).set({ isDefault: true }).where(and(eq(addresses.id, id), eq(addresses.userId, userId))),
    ]);
    return c.json({ ok: true });
  })

  .delete("/sessions/:id", async (c) => {
    await revokeUserSession(userIdOf(c), c.req.param("id"));
    return c.json({ ok: true });
  })

  .post("/sessions/revoke-others", async (c) => {
    await revokeOtherSessions(userIdOf(c), c.get("session").sid);
    return c.json({ ok: true });
  });
