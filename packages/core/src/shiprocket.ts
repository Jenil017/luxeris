// Shiprocket courier aggregator, server-side only. API v1, contracts from
// https://apidocs.shiprocket.in/ (checked 2026-12). There is NO sandbox: every
// write acts on the live account, and assigning an AWB charges the wallet.
// One exported function per Shiprocket call, so the caller can save progress
// after each step and a retry resumes instead of booking (and paying) twice (D-8).
import { normalizeIndianPhone } from "./format";

const BASE = "https://apiv2.shiprocket.in/v1/external";
const TIMEOUT_MS = 15_000;
// ponytail: one box size for every parcel (15×12×10 cm = 0.36 kg volumetric,
// under the first 500 g slab). Make it per-product if big items are added.
const BOX_CM = { length: 15, breadth: 12, height: 10 };
// Shiprocket's own test AWB, sent when the webhook is saved. Never act on it.
export const TEST_AWB = "123456";

const env = () => ({
  email: process.env.SHIPROCKET_EMAIL ?? "",
  password: process.env.SHIPROCKET_PASSWORD ?? "",
  pickupLocation: process.env.SHIPROCKET_PICKUP_LOCATION ?? "",
  pickupPincode: process.env.SHIPROCKET_PICKUP_PINCODE ?? "",
});

/** Without all four, shipping stays manual (courier + tracking typed by hand). */
export function shiprocketConfigured(): boolean {
  const e = env();
  return !!(e.email && e.password && e.pickupLocation && /^\d{6}$/.test(e.pickupPincode));
}

/** A failure whose message is Shiprocket's own reason (e.g. low wallet), fit to show the admin. */
export class ShiprocketError extends Error {}

const messageOf = (d: unknown): string | null => {
  if (!d || typeof d !== "object") return null;
  const o = d as Record<string, unknown>;
  for (const k of ["message", "error", "awb_assign_error"]) if (typeof o[k] === "string" && o[k]) return o[k] as string;
  return null;
};

// Token lasts ~10 days; per-isolate cache, re-login on 401 (no refresh endpoint).
let cached: { token: string; until: number } | null = null;

async function login(): Promise<string> {
  const { email, password } = env();
  const res = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = (await res.json().catch(() => null)) as { token?: string } | null;
  if (!res.ok || !data?.token) throw new ShiprocketError("Shiprocket sign-in failed. Check the API user's email and password.");
  cached = { token: data.token, until: Date.now() + 9 * 24 * 3600_000 };
  return data.token;
}

async function call<T>(path: string, init: { method?: "GET" | "POST"; body?: unknown; okStatuses?: number[] } = {}, retry = true): Promise<T> {
  const token = cached && cached.until > Date.now() ? cached.token : await login();
  const res = await fetch(`${BASE}${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 401 && retry) {
    cached = null;
    return call<T>(path, init, false);
  }
  const data: unknown = await res.json().catch(() => null);
  if (res.status === 429) throw new ShiprocketError("Shiprocket is busy right now. Wait a minute and try again.");
  if (!res.ok && !init.okStatuses?.includes(res.status)) {
    console.error(JSON.stringify({ msg: "shiprocket error", path: path.split("?")[0], status: res.status, detail: messageOf(data) }));
    throw new ShiprocketError(messageOf(data) ?? `Shiprocket answered ${res.status}.`);
  }
  return data as T;
}

/* ---------------------------- Serviceability ---------------------------- */

export interface CourierQuote {
  courierId: number;
  name: string;
  /** Total the wallet is charged (freight + COD fee), from your rate card. */
  rate: number;
  etaDays: number | null;
  cod: boolean;
}

interface RawCourier {
  courier_company_id: number;
  courier_name: string;
  rate: number | string;
  estimated_delivery_days?: string;
  cod?: number;
  blocked?: number;
}

/** Couriers that can carry this parcel, cheapest first. Empty when none can. */
export async function quoteCouriers(q: { pincode: string; weightKg: number; cod: boolean; declaredValue: number }): Promise<CourierQuote[]> {
  const params = new URLSearchParams({
    pickup_postcode: env().pickupPincode,
    delivery_postcode: q.pincode,
    weight: String(q.weightKg),
    cod: q.cod ? "1" : "0",
    declared_value: String(q.declaredValue),
  });
  // 404 = no courier serves this pincode, not an error.
  const r = await call<{ data?: { available_courier_companies?: RawCourier[] } }>(`/courier/serviceability/?${params}`, { okStatuses: [404] });
  return (r?.data?.available_courier_companies ?? [])
    .filter((c) => !c.blocked && typeof c.rate === "number" && (!q.cod || c.cod === 1))
    .map((c) => {
      const eta = Number(c.estimated_delivery_days);
      return { courierId: c.courier_company_id, name: c.courier_name, rate: Math.round(c.rate as number), etaDays: Number.isFinite(eta) && eta > 0 ? eta : null, cod: c.cod === 1 };
    })
    .sort((a, b) => a.rate - b.rate);
}

/* ------------------------------ Booking steps ------------------------------ */

export interface ShipOrderInput {
  orderNo: string;
  createdAt: Date;
  cod: boolean;
  /** What the courier collects on COD: our order total, all in. */
  total: number;
  weightKg: number;
  customer: { name: string; email: string; phone: string; address: string; city: string; state: string; pincode: string };
  items: { slug: string; name: string; variantLabel: string | null; qty: number; price: number }[];
}

/** "2026-12-25 14:30" in IST, the format order_date takes. */
const istStamp = (d: Date) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 16).replace("T", " ");

/** Step 1: create the order on Shiprocket. Safe to repeat: the same order_id returns the existing order. */
export async function createShipOrder(i: ShipOrderInput): Promise<{ shipOrderId: string; shipmentId: string }> {
  // Shiprocket refuses the same SKU twice in one order: merge lines per SKU.
  const lines = new Map<string, { name: string; sku: string; units: number; selling_price: number }>();
  for (const it of i.items) {
    const sku = (it.variantLabel ? `${it.slug}-${it.variantLabel}` : it.slug).toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50);
    const name = (it.variantLabel ? `${it.name} (${it.variantLabel})` : it.name).slice(0, 200);
    const prev = lines.get(sku);
    lines.set(sku, prev ? { ...prev, units: prev.units + it.qty } : { name, sku, units: it.qty, selling_price: it.price });
  }
  const [first = i.customer.name, ...rest] = i.customer.name.trim().split(/\s+/);
  const r = await call<{ order_id?: number; shipment_id?: number | null }>("/orders/create/adhoc", {
    method: "POST",
    body: {
      order_id: i.orderNo,
      order_date: istStamp(i.createdAt),
      pickup_location: env().pickupLocation,
      billing_customer_name: first,
      billing_last_name: rest.join(" "),
      billing_address: i.customer.address.slice(0, 190),
      billing_city: i.customer.city.slice(0, 30),
      billing_pincode: i.customer.pincode,
      billing_state: i.customer.state,
      billing_country: "India",
      billing_email: i.customer.email,
      billing_phone: normalizeIndianPhone(i.customer.phone),
      shipping_is_billing: true,
      order_items: [...lines.values()],
      payment_method: i.cod ? "COD" : "Prepaid",
      // "The total is not calculated automatically": sub_total IS the order value
      // (and the COD amount). Our total already has shipping and discount in it, so
      // no separate shipping/discount fields that could be counted twice.
      // verifyShipOrderTotal() checks what Shiprocket stored before a courier is booked.
      sub_total: i.total,
      ...BOX_CM,
      weight: i.weightKg,
    },
  });
  if (!r?.order_id || !r.shipment_id) throw new ShiprocketError(messageOf(r) ?? "Shiprocket created the order but no shipment.");
  return { shipOrderId: String(r.order_id), shipmentId: String(r.shipment_id) };
}

/** Before booking a COD courier: the amount Shiprocket will collect must be our total. */
export async function verifyShipOrderTotal(shipOrderId: string, expected: number): Promise<void> {
  const r = await call<{ data?: { total?: string | number } }>(`/orders/show/${shipOrderId}`);
  const got = Number(r?.data?.total);
  if (!Number.isFinite(got) || Math.round(got) !== expected)
    throw new ShiprocketError(`Shiprocket shows ₹${Number.isFinite(got) ? got : "?"} for this order but the order total is ₹${expected}. Fix it in Shiprocket before booking.`);
}

// A repeat after a timeout is refused with the AWB the first call already bought.
const ALREADY_ASSIGNED = /AWB is already assigned with awb - (\S+)/i;

/** Step 2: book the courier. Charges the wallet. A repeat returns the AWB already bought (no second charge). */
export async function assignAwb(shipmentId: string, courierId: number | null): Promise<{ awb: string; courierName: string }> {
  let r: { awb_assign_status?: number; status_code?: number; response?: { data?: { awb_code?: string; courier_name?: string; awb_assign_error?: string } } };
  try {
    r = await call("/courier/assign/awb", {
      method: "POST",
      body: { shipment_id: Number(shipmentId), ...(courierId ? { courier_id: courierId } : {}) },
    });
  } catch (err) {
    const m = err instanceof ShiprocketError ? ALREADY_ASSIGNED.exec(err.message) : null;
    if (m?.[1]) return { awb: m[1], courierName: "" };
    throw err;
  }
  const d = r?.response?.data;
  if (r?.awb_assign_status === 1 && d?.awb_code) return { awb: d.awb_code, courierName: d.courier_name ?? "" };
  if (r?.status_code === 350) throw new ShiprocketError("Shiprocket wallet balance is too low. Recharge the wallet, then try again.");
  const reason = d?.awb_assign_error || messageOf(r) || "Shiprocket couldn't assign a courier.";
  const again = ALREADY_ASSIGNED.exec(reason);
  if (again?.[1]) return { awb: again[1], courierName: "" };
  throw new ShiprocketError(reason);
}

/** Step 3: ask the courier to collect. Safe to repeat ("Already in Pickup Queue"). */
export async function requestPickup(shipmentId: string): Promise<{ pickupAt: string | null }> {
  try {
    const r = await call<{ pickup_status?: number; response?: { pickup_scheduled_date?: string } }>("/courier/generate/pickup", {
      method: "POST",
      body: { shipment_id: [Number(shipmentId)] },
    });
    if (r?.pickup_status !== 1) throw new ShiprocketError(messageOf(r) ?? "Shiprocket couldn't schedule the pickup.");
    return { pickupAt: r.response?.pickup_scheduled_date ?? null };
  } catch (err) {
    if (err instanceof ShiprocketError && /already in pickup queue/i.test(err.message)) return { pickupAt: null };
    throw err;
  }
}

/** Step 4: the shipping label PDF (needs AWB + pickup first). */
export async function generateLabel(shipmentId: string): Promise<string> {
  const r = await call<{ label_created?: number; label_url?: string; response?: string }>("/courier/generate/label", {
    method: "POST",
    body: { shipment_id: [Number(shipmentId)] },
  });
  if (r?.label_created !== 1 || !r.label_url) throw new ShiprocketError(r?.response || messageOf(r) || "Shiprocket couldn't make the label yet.");
  return r.label_url;
}

/** Release the courier but keep the Shiprocket order, so it can be booked again. Only before pickup. */
export async function cancelAwb(awb: string): Promise<void> {
  const r = await call<{ message?: string }>("/orders/cancel/shipment/awbs", { method: "POST", body: { awbs: [awb] } });
  if (r?.message && /cannot be cancelled/i.test(r.message)) throw new ShiprocketError("The courier has already picked this parcel up, so it can't be cancelled.");
}

/** Cancel the whole Shiprocket order (our order is being cancelled). Free before pickup; refused after. */
export async function cancelShipOrder(shipOrderId: string): Promise<void> {
  try {
    await call("/orders/cancel", { method: "POST", body: { ids: [Number(shipOrderId)] } });
  } catch (err) {
    if (err instanceof ShiprocketError && /cannot cancel/i.test(err.message))
      throw new ShiprocketError("The courier has already picked this parcel up, so it can't be cancelled. It will be delivered or come back as a return.");
    throw err;
  }
}

/* ------------------------------ Tracking ------------------------------ */

/**
 * Shiprocket shipment_status_id → our order status. null = no status change
 * (keep the label for the admin). IDs: https://apidocs.shiprocket.in/guides/tracking-statuses/
 * 8 (cancelled) is not mapped: it also fires when Shiprocket drops a missed pickup,
 * which only releases the courier; our order stays live (see the webhook).
 */
export function mapShipmentStatus(id: number): "packed" | "shipped" | "out_for_delivery" | "delivered" | "rto" | null {
  if ([1, 2, 3, 4, 5, 27].includes(id)) return "packed";
  if ([6, 18, 38, 42].includes(id)) return "shipped";
  if (id === 17) return "out_for_delivery";
  if (id === 7 || id === 23) return "delivered";
  if ([9, 10, 14, 40, 41, 46, 74, 78].includes(id)) return "rto";
  return null;
}
