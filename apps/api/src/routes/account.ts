import { Hono } from "hono";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@lux/core/db";
import { users, addresses, orders, orderItems } from "@lux/core/db/schema";
import { listSessions, revokeOtherSessions, revokeSessionJti } from "@lux/core/session";
import { getOrderWithDetail } from "@lux/core/order-detail";
import { orderIdFromNumber } from "@lux/core/orders";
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
    const currentJti = String(c.get("session").jti ?? "");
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
      sessions: sessions.map((s) => ({
        jti: s.jti,
        userAgent: s.userAgent,
        ip: s.ip,
        createdAt: s.createdAt,
        current: s.jti === currentJti,
      })),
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

  .delete("/sessions/:jti", async (c) => {
    await revokeSessionJti(userIdOf(c), c.req.param("jti"));
    return c.json({ ok: true });
  })

  .post("/sessions/revoke-others", async (c) => {
    await revokeOtherSessions(userIdOf(c), String(c.get("session").jti ?? ""));
    return c.json({ ok: true });
  });
