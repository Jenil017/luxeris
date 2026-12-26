# Shiprocket Delivery Integration — Implementation Plan

> Status: **SUPERSEDED: built** (2026-12-25) on the Workers/Turso stack. As-built design: `docs/DECISIONS.md` D-8; setup: `docs/GO_LIVE.md`. Kept for history; the stack details below are outdated.
> Project: Maison Luxe (Luxeris / Rosevex) — Next.js 16.2 + Drizzle + Neon Postgres
> Audience: D2C, mostly intra-Gujarat, Meta ads traffic
> Decisions locked in: **Aggregator = Shiprocket**, **Manual-confirm shipments**, **COD + Prepaid**

---

## 0. Why Shiprocket (the short version)

You ship from one home/warehouse, mostly within Gujarat, at low volume. A single
courier (Delhivery direct, etc.) needs a volume contract and locks you to one
carrier's pincode coverage. An **aggregator** sits on top of 15–25 couriers, auto-
picks the cheapest serviceable one per order, schedules pickup from your address,
and pushes one unified tracking feed. Shiprocket is the most-documented, self-serve,
no-minimum-volume aggregator — the right starting point.

We build behind an **adapter interface** so switching to NimbusPost/iThink later is a
one-file change, not a rewrite. That removes the "what if I picked wrong" risk.

### ⚠️ Verify before you sign up (could not fetch live pages — confirm on shiprocket.com)
1. **Current plan / monthly platform fee** — there's a free "Lite" tier; confirm it still exists and what it caps.
2. **Sandbox/test environment** — Shiprocket's sandbox has historically been limited. Plan B is to test against production with real test orders you cancel before pickup (cancel-before-AWB = no charge). Confirm current sandbox status.
3. **Wallet model** — Shiprocket is *prepaid wallet*: you load money, shipping is deducted per AWB. Budget ~₹50–80 per intra-Gujarat 500g surface parcel (confirm live rates).
4. **API access** — confirm API is available on your chosen plan (it's normally available to all sellers via Settings → API → Configure → Create an API user).

---

## 1. Architecture overview

```
CHECKOUT (customer)
  └─ enters pincode → POST /api/serviceability → "Delivers in 3–4 days, COD available, ₹49"
  └─ places order (COD, or after Cashfree paid) → orders row (status: confirmed)   [EXISTS]

ADMIN (you)
  └─ /admin/orders/[id] → click "Create Shipment & Schedule Pickup"
       → createShipment() server action:
           Shiprocket: create order → request AWB (courier) → schedule pickup
       → save trackingNumber(AWB) + courier + shipmentId + labelUrl + pickupScheduledAt
       → status → "packed", insert orderEvent
  └─ print label (labelUrl) → delivery agent picks up from YOUR address

IN TRANSIT (automatic)
  └─ Shiprocket POSTs status → /api/webhooks/shiprocket
       → verify token → map status → insert orderEvent + update orders.status

CUSTOMER
  └─ /track-order reads orderEvents from OUR db → live timeline   [EXISTS, auto-populated]
```

Key insight from the codebase audit: **the customer tracking page, the `orderEvents`
table, and the `courier`/`trackingNumber` columns already exist.** The webhook simply
starts feeding real data into machinery you already built. Most of this is *additive*.

---

## 2. Database changes

All money is whole-rupee integers (existing convention). Add to the `orders` table in
[src/lib/db/schema.ts](src/lib/db/schema.ts) — these are **nullable additive columns**, safe to `db:push`:

```ts
// inside orders = pgTable("orders", { ... existing ... ,

  // --- Shiprocket shipment linkage (filled when admin creates the shipment) ---
  shipmentProvider: varchar("shipment_provider", { length: 20 }), // "shiprocket"
  shipmentOrderId:  text("shipment_order_id"),   // Shiprocket order_id (their internal)
  shipmentId:       text("shipment_id"),         // Shiprocket shipment_id (for AWB/pickup/cancel)
  awbCode:          text("awb_code"),            // = courier AWB; mirror into trackingNumber too
  labelUrl:         text("label_url"),           // PDF label to print
  manifestUrl:      text("manifest_url"),        // PDF manifest (optional)
  pickupScheduledAt: timestamp("pickup_scheduled_at", { withTimezone: true }),
  codRemitted:      boolean("cod_remitted").notNull().default(false), // COD payout received
})
```

### Status enum extension
Current statuses: `confirmed | packed | shipped | out_for_delivery | delivered | cancelled`.
Add **`rto`** (return to origin) — common for COD in Tier-2/3 Gujarat. Update
[src/lib/orders.ts](src/lib/orders.ts):

```ts
// ALL_STATUSES becomes:  [...TRACKABLE_STATUSES, "cancelled", "rto"]
// STATUS_LABEL gains:     rto: "Returned to Sender"
// FULFILLMENT_STEPS stays as-is (rto is a terminal off-track state, like cancelled)
```

### Migration
```
npm run db:push    # additive nullable columns — no data migration needed
```
(Same as the `revokedSessions` note in schema.ts — push creates the new columns.)

---

## 3. New files

```
src/lib/shipping/
  ├─ types.ts          # vendor-neutral interfaces
  ├─ provider.ts       # adapter interface + getShippingProvider() factory
  └─ shiprocket.ts     # Shiprocket implementation
src/app/api/
  ├─ serviceability/route.ts          # POST {pincode} → serviceability + rate
  └─ webhooks/shiprocket/route.ts     # status push receiver
```

Modified files:
```
src/lib/db/schema.ts                          # add columns (§2)
src/lib/orders.ts                             # add rto status (§2)
src/lib/actions/admin.ts                      # add createShipment(), cancelShipment()
src/app/admin/(dashboard)/orders/[id]/page.tsx# "Create Shipment" button + label link
src/components/checkout-client.tsx            # pincode serviceability check
.env.example / .env.local                     # Shiprocket secrets (§7)
```

---

## 4. The shipping adapter (vendor-neutral)

### `src/lib/shipping/types.ts`
```ts
export interface ServiceabilityResult {
  serviceable: boolean;
  codAvailable: boolean;
  etaDays: number | null;        // estimated delivery days
  cheapestRate: number | null;   // INR, for display only — we still charge our flat ₹49
  recommendedCourierId: number | null;
}

export interface CreateShipmentInput {
  orderNumber: string;           // human number e.g. "1024"
  paymentMethod: "cod" | "prepaid";
  total: number;                 // INR (COD amount to collect; 0 effect for prepaid)
  subtotal: number;
  items: { name: string; sku: string; qty: number; price: number }[];
  customer: {
    name: string; email: string; phone: string;
    address: string; city: string; state: string; pincode: string;
  };
  weightKg: number;              // default 0.5 if unknown
  dimensionsCm?: { length: number; breadth: number; height: number };
}

export interface CreateShipmentResult {
  shipmentOrderId: string;       // provider order id
  shipmentId: string;            // provider shipment id
  awbCode: string;               // tracking number
  courierName: string;
  labelUrl: string | null;
  pickupScheduledAt: Date | null;
}

// Normalized status pushed by webhooks → our enum
export type NormalizedStatus =
  | "packed" | "shipped" | "out_for_delivery" | "delivered" | "cancelled" | "rto";

export interface TrackingUpdate {
  awbCode: string;
  status: NormalizedStatus;
  note: string | null;          // raw courier remark for the timeline
  occurredAt: Date | null;
}
```

### `src/lib/shipping/provider.ts`
```ts
import type { ServiceabilityResult, CreateShipmentInput, CreateShipmentResult } from "./types";

export interface ShippingProvider {
  configured(): boolean;
  checkServiceability(deliveryPincode: string, weightKg: number, cod: boolean): Promise<ServiceabilityResult>;
  createShipment(input: CreateShipmentInput): Promise<CreateShipmentResult>;
  cancelShipment(shipmentId: string): Promise<void>;
}

export function getShippingProvider(): ShippingProvider {
  // single switch point — swap to nimbuspost later without touching callers
  return shiprocket;
}
```

### `src/lib/shipping/shiprocket.ts` (shape — mirrors your cashfree.ts style)
Shiprocket REST API, base `https://apiv2.shiprocket.in/v1/external`:

| Step | Endpoint | Notes |
|---|---|---|
| Auth | `POST /auth/login` (email+password) → `token` | Token valid ~10 days. **Cache it** (module-level w/ expiry, or a tiny `kv`/db row). Re-login on 401. |
| Serviceability | `GET /courier/serviceability/?pickup_postcode=&delivery_postcode=&cod=&weight=` | Returns courier list w/ rates + ETA. Pick cheapest serviceable. |
| Create order | `POST /orders/create/adhoc` | Maps our order → their schema. `payment_method`: `COD` or `Prepaid`. `pickup_location` = your nickname. |
| Assign AWB | `POST /courier/assign/awb` (shipment_id, courier_id) | Returns AWB + courier name. |
| Schedule pickup | `POST /courier/generate/pickup` (shipment_id) | Agent dispatched to your address. |
| Label | `POST /courier/generate/label` (shipment_ids[]) | Returns label PDF url. |
| Cancel | `POST /orders/cancel` (ids[]) | Free if before pickup. |

### ✅ VERIFIED API contract (from working repo: github.com/ranvijay007/nextjs-shiprocket-integration)
Base URL (env `SHIPROCKET_API_URL`): `https://apiv2.shiprocket.in/v1/external`

| Op | Endpoint | Method | Notes |
|---|---|---|---|
| Auth | `/auth/login` | POST | body `{email, password}` → `{token}`. Token lifetime ~10 days. |
| Serviceability | `/courier/serviceability?pickup_postcode=&delivery_postcode=&weight=&cod=&mode=Surface` | GET | `Bearer token`. Response: `data.recommended_courier_company_id`, `data.available_courier_companies[]` → each `.rate`, `.etd`, `.courier_company_id`. |
| Create order | `/orders/create/adhoc` | POST | full payload below → returns `{order_id, shipment_id, ...}`. |
| Assign AWB | `/courier/assign/awb` | POST | body `{shipment_id, courier_id}` → AWB + courier name. |

**create/adhoc payload (verified field names):** `order_id, order_date, pickup_location,
billing_customer_name, billing_last_name, billing_address, billing_address_2, billing_city,
billing_pincode, billing_state, billing_country, billing_email, billing_phone, shipping_phone,
shipping_is_billing (1), order_items[] {name, sku, units, selling_price, discount, tax, hsn},
payment_method ("Prepaid"|"COD"), shipping_charges, sub_total, length, breadth, height, weight`.

### 🔴 Production fixes vs. the reference repo (the repo is a DEMO — do NOT copy these mistakes)
1. **Auth + token MUST stay server-side.** Demo caches token in browser `localStorage` and
   calls auth client-side — a security hole (anyone can read it and ship on your account).
   Ours: token lives in the server action / module memory, like `cashfree.ts`. Never sent to client.
2. **No hardcoding.** Demo hardcodes pickup pincode `302017`, weight `0.200`, order_id `12345`,
   a "Jeans" item, dims `10×10×10`. Ours pulls real values from `orders`/`orderItems` + env.
3. **COD handling.** Demo forces `cod=0` + `payment_method: "Prepaid"`. Ours maps
   `order.paymentMethod` → COD/Prepaid AND passes the correct `cod` flag to serviceability
   (COD serviceability ≠ prepaid serviceability).
4. **Persist + webhook.** Demo only `console.log`s results. Ours saves shipment_id/AWB/courier/
   label to `orders`, and adds the tracking webhook → `orderEvents` (live tracking; demo has none).

Auth-token caching pattern (avoid re-login every call):
```ts
let cachedToken: { value: string; expiresAt: number } | null = null;
async function token(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  const res = await fetch(`${BASE}/auth/login`, { method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: process.env.SHIPROCKET_EMAIL, password: process.env.SHIPROCKET_PASSWORD }) });
  if (!res.ok) throw new Error(`Shiprocket auth failed: ${res.status} ${await res.text()}`);
  const { token } = await res.json();
  cachedToken = { value: token, expiresAt: Date.now() + 9 * 24 * 3600_000 }; // ~9 days
  return token;
}
```
> ⚠️ Serverless caveat: module-level cache lives only per warm Lambda. That's fine
> (worst case: an extra login per cold start). If it gets chatty, persist the token in
> a tiny `app_secrets` table or Neon row. Start simple.

---

## 5. Admin: create shipment

Add to [src/lib/actions/admin.ts](src/lib/actions/admin.ts) (same `assertAdmin()` + `revalidatePath` pattern as `updateOrderStatus`):

```ts
export async function createShipment(formData: FormData) {
  await assertAdmin();
  const id = Number(formData.get("id"));
  const [order] = await db.select().from(orders).where(eq(orders.id, id));
  if (!order) return;
  if (order.awbCode) return; // idempotent: already shipped

  const provider = getShippingProvider();
  if (!provider.configured()) throw new Error("Shipping not configured");

  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id));

  const result = await provider.createShipment({
    orderNumber: String(orderNumber(order.id)),
    paymentMethod: order.paymentMethod === "cod" ? "cod" : "prepaid",
    total: order.total, subtotal: order.subtotal,
    items: items.map(i => ({ name: i.name, sku: i.slug, qty: i.qty, price: i.price })),
    customer: {
      name: order.customerName, email: order.email, phone: order.phone,
      address: order.address, city: order.city, state: order.state, pincode: order.pincode,
    },
    weightKg: 0.5, // TODO: derive from product weights later
  });

  await db.update(orders).set({
    shipmentProvider: "shiprocket",
    shipmentOrderId: result.shipmentOrderId,
    shipmentId: result.shipmentId,
    awbCode: result.awbCode,
    trackingNumber: result.awbCode,        // mirror so existing UI shows it
    courier: result.courierName,
    labelUrl: result.labelUrl,
    pickupScheduledAt: result.pickupScheduledAt,
    status: "packed",
  }).where(eq(orders.id, id));

  await db.insert(orderEvents).values({
    orderId: id, status: "packed",
    note: `Shipment created · ${result.courierName} · AWB ${result.awbCode}`,
  });

  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin/orders");
}
```

UI in [src/app/admin/(dashboard)/orders/[id]/page.tsx](src/app/admin/(dashboard)/orders/%5Bid%5D/page.tsx):
- If `!order.awbCode`: show **"Create Shipment & Schedule Pickup"** button (form → `createShipment`).
- If `order.awbCode`: show courier + AWB + **"Print Label"** link (`labelUrl`) + "Cancel Shipment".
- Keep the existing manual courier/tracking form as a fallback (for off-platform shipments).

---

## 6. Tracking webhook (the "live tracking" engine)

`src/app/api/webhooks/shiprocket/route.ts` — mirrors how you'd verify Cashfree:

```ts
export async function POST(req: Request) {
  // 1. AUTH: Shiprocket sends a token header you configure in their dashboard.
  const token = req.headers.get("x-api-key"); // confirm exact header name in SR docs
  if (token !== process.env.SHIPROCKET_WEBHOOK_TOKEN) {
    return new Response("unauthorized", { status: 401 });
  }

  const body = await req.json();
  const update = mapShiprocketStatus(body); // → { awbCode, status, note, occurredAt }
  if (!update) return new Response("ok", { status: 200 }); // ignore unmapped statuses

  // 2. find order by AWB
  const [order] = await db.select().from(orders).where(eq(orders.awbCode, update.awbCode));
  if (!order) return new Response("ok", { status: 200 });

  // 3. IDEMPOTENCY: skip if we already recorded this exact status
  const existing = await db.select().from(orderEvents)
    .where(and(eq(orderEvents.orderId, order.id), eq(orderEvents.status, update.status)));
  if (existing.length) return new Response("ok", { status: 200 });

  // 4. write timeline + advance order status
  await db.insert(orderEvents).values({
    orderId: order.id, status: update.status, note: update.note,
  });
  await db.update(orders)
    .set({ status: update.status })
    .where(eq(orders.id, order.id));

  return new Response("ok", { status: 200 });
}
```

### Status mapping table (Shiprocket → our enum)
Shiprocket sends status strings / codes. Approximate mapping (confirm exact strings in SR webhook docs):

| Shiprocket status | Our status |
|---|---|
| `PICKUP SCHEDULED` / `PICKUP GENERATED` | `packed` |
| `PICKED UP` / `IN TRANSIT` / `SHIPPED` | `shipped` |
| `OUT FOR DELIVERY` | `out_for_delivery` |
| `DELIVERED` | `delivered` |
| `CANCELLED` | `cancelled` |
| `RTO INITIATED` / `RTO DELIVERED` | `rto` |
| (anything else) | ignore — return 200, don't error |

> Always return **200** even for unmapped/duplicate events, or Shiprocket will retry
> and spam you. Only return 401 for bad auth.

**Webhook setup in Shiprocket:** Settings → API → Webhooks → set URL to
`https://YOUR_DOMAIN/api/webhooks/shiprocket` and the secret token.
Locally, expose with `ngrok`/`cloudflared` and point the webhook at the tunnel.

---

## 7. Checkout serviceability check

`src/app/api/serviceability/route.ts`:
```ts
export async function POST(req: Request) {
  const { pincode, cod } = await req.json();
  if (!/^\d{6}$/.test(String(pincode))) return Response.json({ serviceable: false });
  const provider = getShippingProvider();
  if (!provider.configured()) return Response.json({ serviceable: true, etaDays: null }); // graceful: don't block checkout
  const r = await provider.checkServiceability(String(pincode), 0.5, !!cod);
  return Response.json(r);
}
```

In [src/components/checkout-client.tsx](src/components/checkout-client.tsx): when the
pincode field has 6 digits, debounce → POST → show
"✓ Delivers to {city} in ~3–4 days · COD available" or "✗ Not serviceable to this pincode."

> Important: **fail-open**. If the serviceability API is down or unconfigured, do NOT
> block checkout — you'd lose sales. Show nothing and let the order through; you can
> still ship manually.

> Pricing note: keep charging your existing flat ₹49 / free-over-₹699
> ([src/lib/pricing.ts](src/lib/pricing.ts)). Serviceability rate is for *display + your
> margin awareness*, not what you charge the customer. Revisit dynamic pricing later.

---

## 8. Environment variables

Add to [.env.example](.env.example) and fill real values in `.env.local`:
```bash
# ----------------------------------------------------------------------
# Shiprocket (delivery aggregator) — https://app.shiprocket.in
# ----------------------------------------------------------------------
# Create an API user: Settings → API → Configure → Create an API user.
# Use THAT user's email+password here (NOT your main login — must be a different email).
SHIPROCKET_API_URL=https://apiv2.shiprocket.in/v1/external
SHIPROCKET_API_EMAIL=
SHIPROCKET_API_PASSWORD=
# The pickup location NICKNAME you create in Settings → Pickup Addresses.
SHIPROCKET_PICKUP_LOCATION=Primary
# Secret token you set on the webhook (Settings → API → Webhooks).
SHIPROCKET_WEBHOOK_TOKEN=
# Without the above, shipping runs in "manual mode" (your existing flow), so the
# store never breaks if keys are missing — same philosophy as Cashfree demo mode.
```
Accessed via `process.env.X` (no env-validation lib in this project — match existing style).
**Also add all four to the Vercel project env settings** before going live.

---

## 9. Build order (smallest-risk first)

| # | Step | Risk | Outcome |
|---|---|---|---|
| 1 | Schema columns + `rto` status + `db:push` | none (additive) | DB ready |
| 2 | `src/lib/shipping/` adapter + Shiprocket client | low (no callers yet) | core API client |
| 3 | Admin "Create Shipment" button + action | med | **you can ship a real order, agent dispatched** |
| 4 | `/api/webhooks/shiprocket` + status map | med | **live tracking auto-populates** |
| 5 | Checkout serviceability check | low (fail-open) | pincode UX polish |
| 6 | **Phase 2:** Cashfree go-live + payment webhook | med | real payments |

You can stop after step 4 and have a fully working delivery integration; step 5 is polish.

---

## 10. Signup checklist (do this in parallel with the build)

### KYC / GST decision (resolved)
- **Use Aadhaar (Individual/Proprietor) KYC now.** No GST required to ship at low
  volume — intra-Gujarat is GST-exempt below ₹40L turnover; small inter-state sellers
  are exempt below ₹20L (CGST notification). Confirm specifics with a CA before scaling.
- **GST gives Input Tax Credit (reclaim 18% GST on shipping + Meta ads + expenses) and
  B2B invoicing — NOT cheaper shipping rates or better couriers (that's a myth).**
- **Register for GST later when ANY:** ad spend > ~₹20k/mo (ad-spend ITC pays for the CA),
  OR ~150–200+ orders/mo, OR turnover nears ₹20–40L, OR you sell B2B.
- Shiprocket lets you add the GSTIN to KYC later — no account recreation.

### Steps
1. Sign up at **app.shiprocket.in**. Complete KYC with **Aadhaar (Individual/Proprietor)** + PAN + bank account (skip GST for now per above).
2. **Settings → Pickup Addresses** → add your home/warehouse address. Note the **nickname** → `SHIPROCKET_PICKUP_LOCATION`.
3. **Settings → API → Configure → Create an API user** → use that email+password as `SHIPROCKET_EMAIL` / `SHIPROCKET_PASSWORD`.
   - ⚠️ **The API user's email MUST be different from your Shiprocket account login email**, or creation fails. Use an alias e.g. `api.yourstore@gmail.com` or `you+api@gmail.com`.
4. **Load wallet** with a small amount (₹500) to test a real shipment.
   - ⚠️ **Courier/AWB assignment needs enough wallet balance** to cover the shipping charge. If balance is too low (e.g. <₹100), Shiprocket creates the order + shipment ID but assigns **no courier** — the shipment stalls. Load the wallet BEFORE testing AWB assignment.
5. **Settings → API → Webhooks** → set URL + secret token (after step 4 of the build is deployed, or via ngrok locally).
6. Note your default parcel weight/dimensions (jewelry/accessories usually ≤0.5 kg → cheapest slab).

---

## 11. Open questions to resolve before/while building

- **Parcel weight**: hardcode 0.5 kg now, or add a `weightGrams` column to products and sum it? (Recommend: hardcode now, refine later — wrong weight only affects rate estimate, not function.)
- **COD remittance**: track `codRemitted` manually from SR dashboard for now, or build a remittance webhook later? (Recommend: manual now.)
- **RTO handling**: when status hits `rto`, do you want an auto-email to the customer / yourself? (Recommend: yes to yourself, reuse Brevo.)
- **Multi-brand (Luxeris/Rosevex)**: single Shiprocket account + single pickup address for both? (Assume yes unless they ship from different locations.)

---

## 11a. All-India shipping (not just Gujarat)

**Decision: ship all-India from day one. No code changes vs. Gujarat-only.**

The aggregator covers ~24,000+ pincodes nationwide and auto-selects the cheapest
serviceable courier per order (surface for nearby, air for far metros). The same
`createShipment()` / serviceability / webhook flow handles a Surat order and a Guwahati
order identically — do NOT restrict serviceability to Gujarat (you'd reject paying
customers from Meta-ad spillover).

The *only* thing all-India affects is **pricing margin, not code**:
- Intra-Gujarat 500g ≈ ₹50–60; far-zone (Delhi/Bangalore/NE) ≈ ₹70–120+.
- Current flat ₹49 / free-over-₹699 ([src/lib/pricing.ts](src/lib/pricing.ts)) will eat
  the difference on distant orders.
- **Recommendation:** keep flat pricing to start (most orders are Gujarat/nearby). The
  serviceability endpoint returns the *real* rate, so admin can SEE true cost per order.
  Move to zone-based pricing only if far-zone volume grows enough to hurt margins.

## 12. What does NOT change

- Cashfree flow, pricing logic, order creation in `/api/orders`, the customer
  `/track-order` page, the `OrderTracker` component, email confirmations. The
  integration is **additive** — if Shiprocket keys are absent, everything works exactly
  as it does today (manual courier entry still available).
