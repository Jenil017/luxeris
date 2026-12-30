# Decisions

Numbered, newest last. Cite as `D-n` in code comments when a choice looks odd.

## D-1 · Cloudflare-only stack (2026-10-29)
Next.js on Vercel + Neon → React Router v8 SSR storefront (`apps/web`) + Hono API (`apps/api`) on Workers, Turso (libSQL) via Drizzle, R2 for media, pnpm + Turborepo. Free Workers plan.
- Free plan = 10 ms CPU/request: passwords use WebCrypto PBKDF2-SHA256 (100k iterations, the Workers maximum), not bcrypt. Hash strings are self-describing (`pbkdf2$<iter>$…`) so the cost can be raised later.
- Both workers use Smart Placement: requests from India land on far PoPs (NRT/HKG) while Turso is in ap-south-1.

## D-2 · Auth: cookieless bearer tokens in web storage
Access JWT (15 min, carries `sid`) + refresh token (hashed in `refresh_tokens`, rotated on every use) per device session (`auth_sessions`). Every authenticated request re-reads the session row, so logout / "sign out other devices" / password reset take effect immediately. Replaying a used refresh token revokes the whole session, except within a 10 s grace window (two tabs refreshing at once). The client refreshes single-flight within a page and under a Web Lock across tabs.
**Accepted trade-off:** tokens in localStorage are readable by XSS. Mitigations: short access TTL, rotation + family revocation, strict CSP on both apps, no third-party scripts in app shells, JSON-LD escaped.
Because SSR cannot see the token, signed-in pages (account, checkout, admin) render client-side behind `RequireRole`.

## D-3 · Separate admin app on its own origin
`apps/admin` is a Vite SPA served as static assets by its own Worker (`lux-admin`). The admin token never exists on the storefront origin, so a storefront XSS can't reach it. The API only answers `/admin/*` and `/auth/admin/*` for `ADMIN_ORIGIN` (CORS and a server-side origin check). Password-only admin login (no Cloudflare Access) by owner choice.

## D-4 · Engineer-mode defaults NOT applied (deliberate)
- **Master Config for dropdowns:** product categories drive storefront URLs, SEO copy and FAQ content; order statuses drive the tracker logic. Both stay code enums in `@lux/core` (`products.ts`, `orders.ts`).
- **Three image derivatives:** owner chose to serve R2 originals with no resizing, and the store generates no PDFs. Uploads stay a single original.
- **Admin identity:** a single env-configured admin (`ADMIN_EMAIL`/`ADMIN_PASSWORD`); no users/roles table.

## D-5 · Delete policy
Products are soft-deleted (`deleted_at`, forced inactive) and restorable (restored products come back inactive). Order history keeps its own name/price snapshot in `order_items`. Admin changes write an `audit_logs` row in the same `db.batch` as the change.

## D-6 · Orders own their stock; status moves forward only (2026-12-25)
- **Stock** is per product (variants share it). `priceOrder` refuses a quantity above stock, so neither COD nor starting an online payment can oversell. `takeStock()` / `returnStock()` (`@lux/core/stock`) return unexecuted updates that ride in the same `db.batch` as the order write (COD insert, Cashfree finalizer) or the cancel. A paid online order still takes stock if it ran out mid-payment (floored at 0): the customer has paid, the owner sorts it out.
- **Status** follows `nextStatuses()` (`@lux/core/orders`), enforced by the API and used by the admin select: forward only (skipping steps is fine), cancel any time before delivery, delivered and cancelled are final. Backward moves left the customer tracker with out-of-order timestamps. Saving with the same status edits courier/tracking only, and adds a timeline entry only when there's a note.
- **Refunds** are issued in Cashfree (or by hand for COD cash); admin only records them: payment status `refunded`, allowed only on a cancelled, paid order. Revenue counts `paid` only, so a refund drops out of it automatically.

## D-7 · Self-cancel, API refunds, status emails, funnel events (2026-12-25)
- **Customer self-cancel** while the order is `confirmed` or `packed` (`CUSTOMER_CANCELLABLE`, `POST /account/orders/:number/cancel`). A conditional UPDATE is the guard, so a customer and an admin cancelling at once restock only once. Paid online orders then show "Refund due" in admin.
- **Refunds** (supersedes the D-6 refund bullet): admin clicks "Refund via Cashfree" (`POST /admin/orders/:id/refund`), which refunds the full amount through the Cashfree API with `refund_id = refund_<gatewayOrderId>`, so a retry can't refund twice. A refund done by hand in the dashboard can still just be recorded. PENDING refunds are recorded as refunded; add a refund webhook if one ever fails later.
- **Status emails** go out when admin moves an order to shipped, out for delivery or delivered (`sendOrderStatusEmail`, best effort via `waitUntil`).
- **Funnel events** (`product_view`, `add_to_cart`, `checkout_start`, `order_placed`) go to the `analytics_events` table via `POST /events` (sendBeacon, text/plain, storefront origin only, rate limited, always 204). No PII: a random per-tab session id.
- **Responsive images** (`apps/web/app/lib/image.ts`) are built but off (`VITE_IMAGE_RESIZE`), keeping D-4's "serve R2 originals" until the owner enables Cloudflare Images.

## D-8 · Shiprocket courier booking (2026-12-25)
- **Manual confirm, cheapest-first.** Admin opens an order → Courier → compares live rates for the parcel weight (product `weight_grams` × qty + 100 g packing) → books one. No auto-booking on order placement: Shiprocket has no sandbox and every AWB is charged, so a person decides.
- **Resumable, never double-charged.** Each step's ids are saved as it succeeds (`ship_order_id`/`shipment_id`, then `tracking_number` = AWB, then `pickup_at`/`label_url`). Creating the Shiprocket order reuses our order number as its id (idempotent); a repeated AWB call returns the AWB already bought; pickup and label are retry-safe ("Retry pickup & label").
- **COD amount is checked** against Shiprocket's stored order total before the AWB is bought; `sub_total` = our full total, no separate shipping/discount fields.
- **Tracking webhook** `/webhooks/tracking` (token in `x-api-key`, constant-time compare). Maps `shipment_status_id` to our status and applies only forward moves (`nextStatuses`), via a conditional UPDATE, so duplicates and out-of-order deliveries are harmless. Unknown ids and the save-test AWB `123456` are acknowledged and ignored. Shiprocket-side cancel (id 8) only releases the courier.
- **New status `rto`** (returned to sender): final, reachable only after shipped; restocks items once. Shown to the customer as "Returned to us".
- **Cancelling our order** (admin or customer) cancels the Shiprocket order first; refused once the courier has picked it up.
- **Checkout pincode check** `/shipping/check` is advisory and fail-open (cached 6 h per pincode+COD, rate limited). Flat shipping pricing is unchanged.
- **Not built:** NDR (failed-delivery) actions and return pickups; handle them in the Shiprocket panel. Add an API flow when RTO volume justifies it.

## D-9 · Logo: "The Crowned Fruit" (2026-12-25)
- **Wordmark:** "LUXERIS" in Cormorant Garamond SemiBold (SIL OFL; outlines are allowed in a logo), capitals, tracking 0.2em, converted to paths. The pomegranate's crown (its calyx) sits over the X in brand red `#b7162d`. Ink `#291718`. On dark backgrounds: cream text with a lighter `#ff5a6e` crown. Chosen from three concepts, kept in `docs/brand/logo-concepts.html`.
- **Monogram:** a red pomegranate with its crown and a cream serif "L", on a cream tile.
- **Motion:** in the store header only (`components/logo.tsx`, inline SVG; CSS in `app.css`). The crown draws itself in on first load and tips on hover or keyboard focus. Covered by the global reduced-motion rule.
- **Files:**
  - `public/brand/logo.svg`, `logo-light.svg`, `mark.svg`, `logo-email.png` (all-cream, for the red email header; Gmail blocks SVG).
  - `public/icon.svg`, `icon-maskable.svg`, `icon-192/512.png`, `icon-maskable-512.png`, `apple-icon.png`, `og.png`.
  - The admin has copies in `apps/admin/public`.
  - The Organization schema logo is the 512 px PNG.
- **Regenerating:** the files were rendered from the font by a one-off script. A change is a new render, not a hand edit of the paths.

## D-10 · Admin-run configuration and one error surface (2026-12-26)
- **Store settings** (business/GST details, contact, grievance officer, shipping fee and threshold, COD rules, stock alert levels, invoice prefix) are one JSON row in `store_settings`, merged over `DEFAULT_STORE` (`@lux/core/store`) on read, so adding a setting needs no migration. Read through `getStore()` (`@lux/core/settings`), cached 30 s per isolate: an admin save shows on the store within a minute. The storefront root loader passes it to every component (`useStore()`); the API reads it at pricing time. `site.ts` keeps only the brand name and origin.
- **Master config**: one `masters` table + the `MASTERS` registry (`@lux/core/masters`) + one admin page `/master-config/:master`. Lists: categories, HSN/GST tax classes, cancel reasons, return reasons. A new list is a registry entry, not new code. Rows are switched off, never deleted, because products and orders refer to their keys. Starting rows: `pnpm --filter @lux/core db:seed-config` (idempotent).
- **Errors**: every failed action, in both apps, opens one modal (`@lux/ui/error-dialog`, `showError()`), worded by `humanizeError`. Admin mutations route there from the React Query `MutationCache`, except a 400 with per-field messages, which renders next to the fields. Page-load failures stay an in-page panel with Retry. No `console.error` in the browser; the API still logs to `wrangler tail`, its only log.

## D-11 · Stock never blocks an order; every change is recorded (2026-12-26)
- **Orders are taken at any stock level.** The seller restocks within a day, so `priceOrder` no longer refuses a quantity and stock may go below 0. The storefront shows "Ships in 2–3 days" at 0 or below instead of "Sold out"; a line is capped at 10 to stop typos. Supersedes D-6's oversell guard.
- **Stock unit = variant when the product has sizes**, else the product. `products.stock` is kept equal to the sum of its variants inside the same batch. Order lines now store `variant_key` so a cancel or RTO puts stock back on the right size; older lines (null) restock the product.
- **History:** every change writes a `stock_movements` row (change, balance after, reason, order, note, actor) in the same batch as the change: opening, order, cancel, rto, restock, adjust, damage (edit/return come with phases 4 and 6). After creation, stock changes only through orders and Admin → Product → Adjust stock; the product form no longer edits it.
- **Alerts:** levels come from Settings (`lowStockAt`, `criticalStockAt`). When a unit crosses a level on the way down, `ADMIN_EMAIL` gets one email (`alertLowStock`), sent after the order commits; the dashboard counts use the same levels.
- **Variants are matched by key on save**, not deleted and re-inserted, so their ids, stock and history survive edits. SKUs are unique across products and sizes.
- **Categories** are the `category` master list (D-10). Products also get a tax class (HSN + GST), and returnable / exchangeable flags with a window in days.
- **Backfill** after `db:push`: `pnpm --filter @lux/core db:seed-config` sets tax classes by category and moves each sized product's stock onto its first size (both no-ops once done).

## D-12 · Order integrity, verified payments, admin bell + web push (2026-12-30)
- **An order is written in one batch** (`insertOrder`, `@lux/core/order-create`): the row, items, first event and stock draw commit together or not at all. Later statements find the new id as `max(orders.id)`, safe because the batch holds the write lock from its INSERT. Before, a failure between two writes left a paid order with no items.
- **Online payments are confirmed only by the server.** After the Cashfree window closes, and on the confirmation page (every 5 s for 2 min), the browser asks `GET /cashfree/orders/:id`; the API asks Cashfree and creates the order if it is PAID (same idempotent finalizer as the webhook). A PENDING attempt (slow UPI) means "keep checking", never an error; the webhook still creates the order later. The confirmation page shows success only for an order the API returns for this customer.
- **Payment options come from the API** (`paymentOptions`): online only with Cashfree keys (or outside production, as demo); COD follows Settings (on/off, largest order, block after N returned parcels) and the API refuses a COD order that breaks them.
- **Admin status changes are conditional** on the status they read: a customer cancel or courier update in between makes the admin's change lose (409), so a cancelled order can't be revived or restocked twice.
- **Admin notifications**: a `notifications` row per event (new order, customer cancel with reason) is the source of truth; web push (`@block65/webcrypto-web-push`, VAPID, `push_subscriptions` one row per browser endpoint) is a best-effort nudge sent in `waitUntil`. The bell polls the unread count every 60 s while visible. The VAPID public key is served by the API, so the browser can't subscribe with a mismatched key. iOS needs the admin installed to the Home Screen.
