// Shiprocket: admin booking (under /admin, so the admin-origin lock applies),
// the tracking webhook, and the public pincode check used at checkout (D-8).
import { Hono } from "hono";
import { timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@lux/core/db";
import { orderEvents, orderItems, orders, products } from "@lux/core/db/schema";
import { auditStatement } from "@lux/core/audit";
import { sendOrderStatusEmail } from "@lux/core/email";
import { nextStatuses, orderNumber } from "@lux/core/orders";
import { returnStock, STOCK_LINE } from "@lux/core/stock";
import {
  assignAwb,
  cancelAwb,
  createShipOrder,
  generateLabel,
  mapShipmentStatus,
  quoteCouriers,
  requestPickup,
  ShiprocketError,
  shiprocketConfigured,
  TEST_AWB,
  verifyShipOrderTotal,
} from "@lux/core/shiprocket";
import { actorMeta, PINCODE_RE, requireRole, throttle, type AppEnv, type Ctx } from "../lib";

const BOOKABLE = ["confirmed", "packed"];
// ponytail: flat packaging allowance on top of the products' own weight.
const PACKAGING_GRAMS = 100;
const NOT_CONNECTED = "Shiprocket isn't connected yet. Add its keys to the API settings, or enter the courier by hand below.";

const kg = (grams: number) => Math.max(0.05, Math.round(grams) / 1000);

/** Shiprocket reasons are written for sellers, so the admin sees them as they are. */
const shipError = (c: Ctx, err: unknown, done: string) => {
  if (!(err instanceof ShiprocketError)) throw err;
  return c.json({ error: done ? `${done} ${err.message}` : err.message }, 502);
};

async function loadOrder(id: number) {
  const [o] = await db
    .select({
      id: orders.id,
      status: orders.status,
      paymentMethod: orders.paymentMethod,
      total: orders.total,
      createdAt: orders.createdAt,
      customerName: orders.customerName,
      email: orders.email,
      phone: orders.phone,
      address: orders.address,
      city: orders.city,
      state: orders.state,
      pincode: orders.pincode,
      courier: orders.courier,
      trackingNumber: orders.trackingNumber,
      shipOrderId: orders.shipOrderId,
      shipmentId: orders.shipmentId,
      labelUrl: orders.labelUrl,
    })
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);
  return o ?? null;
}

/** Items with each product's current unit weight (a deleted product counts as the default). */
const loadItems = (id: number) =>
  db
    .select({ slug: orderItems.slug, name: orderItems.name, variantLabel: orderItems.variantLabel, qty: orderItems.qty, price: orderItems.price, weightGrams: products.weightGrams })
    .from(orderItems)
    .leftJoin(products, eq(products.slug, orderItems.slug))
    .where(eq(orderItems.orderId, id));

const parcelGrams = (items: { qty: number; weightGrams: number | null }[]) =>
  items.reduce((g, it) => g + (it.weightGrams ?? 300) * it.qty, PACKAGING_GRAMS);

/* -------------------------------- Admin -------------------------------- */

export const adminShipping = new Hono<AppEnv>()
  .use(requireRole("admin"))

  // Couriers for this order, cheapest first, before anything is booked or charged.
  .get("/orders/:id/shipment/quote", async (c) => {
    if (!shiprocketConfigured()) return c.json({ error: NOT_CONNECTED }, 503);
    const o = await loadOrder(Number(c.req.param("id")));
    if (!o) return c.json({ error: "We couldn't find this order." }, 404);
    const items = await loadItems(o.id);
    const asked = Number(c.req.query("weight"));
    const weightGrams = Number.isInteger(asked) && asked >= 50 && asked <= 30_000 ? asked : parcelGrams(items);
    try {
      const couriers = await quoteCouriers({ pincode: o.pincode, weightKg: kg(weightGrams), cod: o.paymentMethod === "cod", declaredValue: o.total });
      return c.json({ weightGrams, couriers: couriers.slice(0, 8) });
    } catch (err) {
      return shipError(c, err, "");
    }
  })

  // Book: create on Shiprocket → buy the AWB → request pickup → label. Each step is
  // saved as it succeeds, so pressing the button again resumes where it stopped.
  .post("/orders/:id/shipment", async (c) => {
    if (!shiprocketConfigured()) return c.json({ error: NOT_CONNECTED }, 503);
    const id = Number(c.req.param("id"));
    const body = (await c.req.json().catch(() => null)) as { courierId?: unknown; weightGrams?: unknown } | null;
    const courierId = Number(body?.courierId);
    const weightGrams = Number(body?.weightGrams);
    if (!Number.isInteger(courierId) || courierId <= 0) return c.json({ error: "Pick a courier." }, 400);
    if (!Number.isInteger(weightGrams) || weightGrams < 50 || weightGrams > 30_000)
      return c.json({ error: "Parcel weight must be between 50 g and 30 kg." }, 400);

    const o = await loadOrder(id);
    if (!o) return c.json({ error: "We couldn't find this order." }, 404);
    if (!BOOKABLE.includes(o.status)) return c.json({ error: "Only orders that haven't shipped yet can be booked with a courier." }, 409);
    if (o.shipmentId && o.trackingNumber) return c.json({ error: "A courier is already booked for this order." }, 409);
    const cod = o.paymentMethod === "cod";
    const n = orderNumber(id);

    let { shipOrderId, shipmentId } = o;
    try {
      if (!shipOrderId || !shipmentId) {
        const items = await loadItems(id);
        ({ shipOrderId, shipmentId } = await createShipOrder({
          orderNo: String(n),
          createdAt: o.createdAt,
          cod,
          total: o.total,
          weightKg: kg(weightGrams),
          customer: { name: o.customerName, email: o.email, phone: o.phone, address: o.address, city: o.city, state: o.state, pincode: o.pincode },
          items,
        }));
        await db.update(orders).set({ shipOrderId, shipmentId, shipmentStatus: "NEW" }).where(eq(orders.id, id));
      }
      if (cod) await verifyShipOrderTotal(shipOrderId, o.total);
    } catch (err) {
      return shipError(c, err, "");
    }

    let awb: string;
    let courierName: string;
    try {
      ({ awb, courierName } = await assignAwb(shipmentId, courierId));
    } catch (err) {
      return shipError(c, err, "The order is on Shiprocket but no courier is booked yet.");
    }
    // The AWB is paid for: save it with the status move, timeline and audit together.
    await db.batch([
      db
        .update(orders)
        .set({ trackingNumber: awb, courier: courierName || o.courier, shipmentStatus: "AWB ASSIGNED", ...(o.status === "confirmed" ? { status: "packed" } : {}) })
        .where(eq(orders.id, id)),
      ...(o.status === "confirmed" ? [db.insert(orderEvents).values({ orderId: id, status: "packed", note: courierName ? `Packed · ${courierName}` : "Packed" })] : []),
      auditStatement({
        ...actorMeta(c),
        action: "shipment_book",
        entityType: "order",
        entityId: id,
        summary: `Order #${n}: courier booked${courierName ? ` (${courierName})` : ""}, AWB ${awb}`,
        after: { shipOrderId, shipmentId, awb, courierName, weightGrams },
      }),
    ]);

    // Pickup and label can be retried from the panel; the booking above stands either way.
    let warning: string | null = null;
    try {
      const { pickupAt } = await requestPickup(shipmentId);
      const labelUrl = await generateLabel(shipmentId).catch((e: unknown) => {
        if (e instanceof ShiprocketError) warning = `Label not ready yet: ${e.message}`;
        return null;
      });
      await db.update(orders).set({ pickupAt, labelUrl, shipmentStatus: "PICKUP GENERATED" }).where(eq(orders.id, id));
    } catch (err) {
      if (!(err instanceof ShiprocketError)) throw err;
      warning = `Courier booked, but the pickup wasn't scheduled: ${err.message} Use "Retry pickup".`;
    }
    return c.json({ ok: true, awb, warning });
  })

  // Retry pickup + label after a partial booking (both safe to repeat).
  .post("/orders/:id/shipment/pickup", async (c) => {
    if (!shiprocketConfigured()) return c.json({ error: NOT_CONNECTED }, 503);
    const o = await loadOrder(Number(c.req.param("id")));
    if (!o) return c.json({ error: "We couldn't find this order." }, 404);
    if (!o.shipmentId || !o.trackingNumber) return c.json({ error: "Book a courier first." }, 409);
    try {
      const { pickupAt } = await requestPickup(o.shipmentId);
      const labelUrl = o.labelUrl ?? (await generateLabel(o.shipmentId));
      await db.update(orders).set({ labelUrl, shipmentStatus: "PICKUP GENERATED", ...(pickupAt ? { pickupAt } : {}) }).where(eq(orders.id, o.id));
      return c.json({ ok: true, labelUrl });
    } catch (err) {
      return shipError(c, err, "");
    }
  })

  // Release the courier (before pickup) but keep the order live, to book again.
  .post("/orders/:id/shipment/cancel", async (c) => {
    if (!shiprocketConfigured()) return c.json({ error: NOT_CONNECTED }, 503);
    const id = Number(c.req.param("id"));
    const o = await loadOrder(id);
    if (!o) return c.json({ error: "We couldn't find this order." }, 404);
    if (!o.trackingNumber || !o.shipmentId) return c.json({ error: "No courier is booked for this order." }, 409);
    try {
      await cancelAwb(o.trackingNumber);
    } catch (err) {
      return shipError(c, err, "");
    }
    await db.batch([
      db.update(orders).set({ trackingNumber: null, courier: null, labelUrl: null, pickupAt: null, shipmentStatus: "CANCELLED" }).where(eq(orders.id, id)),
      auditStatement({
        ...actorMeta(c),
        action: "shipment_cancel",
        entityType: "order",
        entityId: id,
        summary: `Order #${orderNumber(id)}: courier booking cancelled (AWB ${o.trackingNumber})`,
        before: { awb: o.trackingNumber, courier: o.courier },
      }),
    ]);
    return c.json({ ok: true });
  });

/* --------------------------- Webhook + public --------------------------- */

interface TrackingBody {
  awb?: unknown;
  shipment_status_id?: unknown;
  shipment_status?: unknown;
  courier_name?: unknown;
  undelivered_reason?: unknown;
  scans?: { activity?: unknown; location?: unknown; date?: unknown }[] | null;
}

const sameToken = (got: string, want: string) => {
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
};

const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export const shipping = new Hono<AppEnv>()
  // Shiprocket → us on every tracking update. No retries, no ordering, duplicates
  // happen: so forward-only moves (nextStatuses), a conditional UPDATE as the
  // single winner, and always 200 for anything we choose to ignore.
  // The path must not contain "shiprocket" or "sr": Shiprocket rejects such URLs.
  .post("/webhooks/tracking", async (c) => {
    const want = process.env.SHIPROCKET_WEBHOOK_TOKEN ?? "";
    if (!want || !sameToken(c.req.header("x-api-key") ?? "", want)) return c.text("unauthorized", 401);
    const body = (await c.req.json().catch(() => null)) as TrackingBody | null;
    // Shiprocket's sample sends the AWB as text, but some couriers' AWBs arrive as
    // JSON numbers: accept both (an integer only, never 1e+21 style).
    const awb = Number.isSafeInteger(body?.awb) ? String(body?.awb) : str(body?.awb, 60);
    if (!awb || awb === TEST_AWB) return c.text("ok");

    const [o] = await db
      .select({ id: orders.id, status: orders.status, email: orders.email, customerName: orders.customerName, courier: orders.courier })
      .from(orders)
      .where(eq(orders.trackingNumber, awb))
      .limit(1);
    if (!o) return c.text("ok");

    const sid = Number(body?.shipment_status_id);
    const reason = str(body?.undelivered_reason, 120);
    const label = (str(body?.shipment_status, 60) || "UPDATE") + (sid === 21 && reason ? `: ${reason}` : "");
    const scan = [...(body?.scans ?? [])].sort((a, b) => str(b.date).localeCompare(str(a.date)))[0];
    const note = [str(scan?.activity, 160), str(scan?.location, 80)].filter(Boolean).join(" · ") || null;

    // Shipment cancelled on Shiprocket's side (e.g. a missed pickup): the courier is
    // released, our order stays live and can be booked again from the admin.
    if (sid === 8) {
      if (o.status === "packed" || o.status === "confirmed")
        await db.update(orders).set({ trackingNumber: null, courier: null, labelUrl: null, pickupAt: null, shipmentStatus: "CANCELLED" }).where(eq(orders.id, o.id));
      return c.text("ok");
    }

    const next = mapShipmentStatus(sid);
    const moving = !!next && next !== o.status && nextStatuses(o.status).includes(next);
    const courier = str(body?.courier_name, 120) || o.courier;
    const [won] = await db
      .update(orders)
      .set({ shipmentStatus: label, courier, ...(moving && next ? { status: next } : {}) })
      .where(and(eq(orders.id, o.id), eq(orders.status, o.status)))
      .returning({ id: orders.id });
    if (!won || !moving || !next) return c.text("ok");

    // A parcel coming back goes back into stock, once (the conditional UPDATE above won).
    const items = next === "rto" ? await db.select(STOCK_LINE).from(orderItems).where(eq(orderItems.orderId, o.id)) : [];
    await db.batch([
      db.insert(orderEvents).values({ orderId: o.id, status: next, note }),
      ...returnStock(items, { reason: "rto", orderId: o.id, actor: "shiprocket" }),
      auditStatement({
        actor: "shiprocket",
        action: "order_status",
        entityType: "order",
        entityId: o.id,
        summary: `Order #${orderNumber(o.id)}: ${o.status} → ${next} (courier: ${label})${next === "rto" ? " (items restocked)" : ""}`,
        before: { status: o.status },
        after: { status: next, awb },
      }),
    ]);
    c.executionCtx.waitUntil(
      sendOrderStatusEmail({ orderNo: String(orderNumber(o.id)), email: o.email, customerName: o.customerName, status: next, courier, trackingNumber: awb }),
    );
    return c.text("ok");
  })

  // Checkout: "Delivers in about 3 days · COD available". Fail-open: an unknown
  // answer never blocks an order. Cached 6 h per pincode + payment type.
  .get("/shipping/check", async (c) => {
    const pincode = c.req.query("pincode") ?? "";
    const cod = c.req.query("cod") === "1";
    if (!PINCODE_RE.test(pincode)) return c.json({ error: "Enter a valid 6-digit pincode." }, 400);
    if (!shiprocketConfigured()) return c.json({ serviceable: null });

    const key = new Request(`https://cache.internal/shipping/check?pincode=${pincode}&cod=${cod ? 1 : 0}`);
    const hit = await caches.default.match(key);
    if (hit) return c.json(await hit.json());
    const throttled = await throttle(c, "shipping-check", "standard");
    if (throttled) return c.json({ serviceable: null });

    try {
      const couriers = await quoteCouriers({ pincode, weightKg: 0.5, cod, declaredValue: 500 });
      const etas = couriers.map((x) => x.etaDays).filter((d): d is number => d != null);
      const result = { serviceable: couriers.length > 0, etaDays: etas.length ? Math.min(...etas) : null };
      c.executionCtx.waitUntil(
        caches.default.put(key, new Response(JSON.stringify(result), { headers: { "Cache-Control": "max-age=21600", "Content-Type": "application/json" } })),
      );
      return c.json(result);
    } catch (err) {
      console.error(JSON.stringify({ msg: "shipping check failed", error: String(err) }));
      return c.json({ serviceable: null });
    }
  });
