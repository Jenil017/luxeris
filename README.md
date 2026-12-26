# Luxeris storefront

A full e-commerce store for **Luxeris** — skincare, haircare, home care &
wellness — designed for India (INR, Cash on Delivery + **Cashfree** online
payments). Storefront, customer accounts, admin panel, order tracking and
transactional email, all running on **Cloudflare Workers**.

> Product copy, pricing and images are **placeholders**, structured so you can
> swap in real content easily (see [Customising](#customising)).

---

## Tech stack

pnpm + Turborepo monorepo.

| Path | What | Runs as |
| --- | --- | --- |
| `apps/web` | Storefront — **React Router** (framework mode, SSR) + React 19 | Worker `lux-web` |
| `apps/admin` | Admin panel — **Vite** SPA, React Router + TanStack Query | Static assets on Worker `lux-admin` |
| `apps/api` | **Hono** API — the only authorization boundary | Worker `lux-api` |
| `packages/core` | Domain logic, **Drizzle** schema, server-only helpers | — |
| `packages/ui` | Browser API client, session store, shared React pieces, theme CSS | — |

- **Database:** **Turso** (libSQL / SQLite) via **Drizzle ORM**
- **Media:** **Cloudflare R2** (bucket `lux-media`) for admin image uploads
- **Styling:** **Tailwind CSS v4** (`packages/ui/src/theme.css`), Host Grotesk (one family; hierarchy from size and weight), pomegranate-red palette in OKLCH
- **Motion:** CSS scroll-driven reveals and view transitions; **three.js** seed layer in the home hero (`apps/web/app/components/hero-seeds.tsx`), loaded only on capable devices and skipped for reduced motion
- **Auth:** bearer JWT access tokens (`jose`) with refresh; no cookies
- **Validation:** `zod` in the API
- **Rate limiting:** Workers Rate Limiting bindings (`RL_STRICT`, `RL_STANDARD`)
- **Payments:** Cashfree (server order creation, PAID re-verification, signed webhook) + COD
- **Email:** Brevo transactional API

Money is stored as **whole rupees (integers)** everywhere.

## Getting started

Requires Node and **pnpm 10**.

```bash
pnpm install
pnpm dev
```

| App | URL |
| --- | --- |
| Storefront | <http://localhost:5173> |
| Admin | <http://localhost:5174> |
| API | <http://localhost:8787> (`/health`) |

### Local configuration

Each app has its own env files (all git-ignored except where noted):

| File | Holds |
| --- | --- |
| `apps/api/.dev.vars` | `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `AUTH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SITE_URL`, `WEB_ORIGIN`, `ADMIN_ORIGIN`, `ENVIRONMENT`, `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `BREVO_API_KEY`, `ORDER_EMAIL_FROM`, `ORDER_EMAIL_BCC` |
| `apps/web/.dev.vars` | `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `ENVIRONMENT` |
| `apps/web/.env.development` / `.env.production` | `SITE_URL`, `VITE_API_URL`, `VITE_MEDIA_URL` (+ `VITE_CF_BEACON_TOKEN` in production; optional `VITE_IMAGE_RESIZE=1` once Cloudflare Images is on) |
| `apps/admin/.env.development` / `.env.production` | `VITE_API_URL`, `VITE_STORE_URL`, `VITE_MEDIA_URL` |
| `packages/core/.env` | `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` (for `drizzle-kit` + seeding) |

`SITE_URL` is inlined into the web app at build time but read at runtime by the
API — keep the two equal per environment.

### Payments (Cashfree)

Without `CASHFREE_APP_ID` / `CASHFREE_SECRET_KEY` the store runs in **demo
mode** outside production: online checkout simulates a paid order so you can
test the full flow. With keys set, checkout opens the Cashfree modal and the API
**re-checks the order is PAID and re-verifies the amount** before saving it.

Set a webhook in the Cashfree dashboard (Developers → Webhooks, event *Payment
Success*) pointing at `https://<api-host>/webhooks/cashfree`. It is signed with
the secret key and records the order even if the customer closes the tab after
paying. Order creation is idempotent across the webhook and the browser return.

### Order emails (Brevo, optional)

Set `BREVO_API_KEY`, `ORDER_EMAIL_FROM` (e.g. `Luxeris <orders@yourdomain.com>`)
and optionally `ORDER_EMAIL_BCC`. Without a key, emails are skipped silently.

## Database (Turso + Drizzle)

Schema: `packages/core/src/db/schema.ts`. Tables: `users`, `email_verifications`,
`password_resets`, `addresses`, `products`, `product_variants`, `orders`,
`order_items`, `order_events`, `payment_intents`.

```bash
pnpm db:push     # apply schema changes to Turso (review first — it touches the live DB)
pnpm db:seed     # load the starter catalog (fresh DB only)
pnpm db:studio   # browse data in Drizzle Studio
```

libSQL does not reliably fire `ON DELETE CASCADE` — delete children explicitly
or soft-delete (products are soft-deleted).

## Scripts (repo root)

| Command | Description |
| --- | --- |
| `pnpm dev` | Run web, admin and API together |
| `pnpm build` | Production build of every app |
| `pnpm typecheck` | Type-check every package |
| `pnpm lint` | ESLint every package |
| `pnpm deploy` | `wrangler deploy` every Worker |
| `pnpm db:push` / `db:seed` / `db:studio` | Database tasks (see above) |

## API overview

`apps/api/src/routes/`:

- **`auth.ts`** — `/auth/signup`, `/auth/login`, `/auth/admin/login`, `/auth/refresh`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`
- **`account.ts`** — `/account` profile, checkout prefill, order detail, self-cancel before shipping, addresses, sessions
- **`checkout.ts`** — `/cashfree/order`, `/orders`, `/track`, `/webhooks/cashfree`
- **`admin.ts`** — `/admin/stats`, products (CRUD + restore), orders (status + customer status emails, payment, Cashfree refund), customers, `/admin/upload` (R2)
- **`events.ts`** — `POST /events`: storefront funnel events into `analytics_events`

CORS is split by origin: `/admin/*` answers only `ADMIN_ORIGIN`, storefront
routes only `WEB_ORIGIN`. Errors never expose internals.

## Customising

- **Products, categories, seed catalog** → `packages/core/src/products.ts`
  (live catalog is in the DB — edit it in the admin panel)
- **Product images** → upload in the admin panel (stored in R2), or the starter
  photos in `apps/web/public/products/<slug>/`
- **Reviews / FAQs / coupons** → `packages/core/src/{reviews,faqs,coupons}.ts`
  (reviews start empty; star ratings appear only from real reviews added there)
- **Site config** (name, domain, WhatsApp, email) → `packages/core/src/site.ts`
- **Free-shipping threshold** → `FREE_SHIP_THRESHOLD` in `packages/core/src/shipping.ts`
- **Palette / fonts** → `packages/ui/src/theme.css` (`@theme` tokens)
- **Storefront pages** → `apps/web/app/routes/` (homepage is `home.tsx`)
- **Contact** → WhatsApp only (`SITE.whatsapp`); there is no contact form.

## Admin panel

Sign in on the admin app with `ADMIN_EMAIL` / `ADMIN_PASSWORD`. It runs on its
own origin so a storefront XSS can never read admin tokens.

- **Dashboard** — revenue, counts, recent orders, low stock
- **Products** — create / edit / soft-delete / restore, variants, image upload
- **Orders** — move through **Confirmed → Packed → Shipped → Out for Delivery →
  Delivered** (or Cancelled) with courier, tracking number and note; each change
  becomes a timeline event the customer sees
- **Customers** — registered customers with order counts and total spent

## Customer features

Sign up / log in, password reset, saved addresses, order history, session
management, and **Track Order** (`/track-order`, order number + email for
guests). Guest checkout works without an account. The storefront is an
installable PWA with an offline page.

## Deploy (Cloudflare)

1. Set secrets for each Worker with `wrangler secret put <NAME>`:
   - `lux-api`: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `AUTH_SECRET`,
     `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`,
     `BREVO_API_KEY`, `ORDER_EMAIL_FROM`, `ORDER_EMAIL_BCC`
   - `lux-web`: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`
2. Check the `vars` in `apps/api/wrangler.jsonc` (`SITE_URL`, `WEB_ORIGIN`,
   `ADMIN_ORIGIN`, `R2_PUBLIC_URL`, `CASHFREE_ENV`) and the `.env.production`
   files in `apps/web` and `apps/admin`.
3. `pnpm deploy` from the repo root.

Schema changes are **not** applied on deploy — run `pnpm db:push` separately.

## Before you go live — checklist

- [ ] Set domain, WhatsApp number & email in `packages/core/src/site.ts`
- [ ] Point `SITE_URL` / origins / `VITE_*` URLs at the real domains
- [ ] Replace placeholder prices, copy and photos (admin panel)
- [ ] Add real customer reviews to `packages/core/src/reviews.ts` (never invented ones)
- [ ] Add legal business name, address and grievance officer (E-Commerce Rules 2020)
- [ ] Fix MRPs to match the packs, and remove unearned "Bestseller" badges (admin panel)
- [ ] Review & finalise legal text (Shipping / Returns / Privacy / Terms)
- [ ] Cashfree **production** keys + `CASHFREE_ENV=production` + webhook URL
- [ ] Rotate `TURSO_AUTH_TOKEN`, `AUTH_SECRET`, Brevo key; set a strong `ADMIN_PASSWORD`
- [ ] Verify a sending domain in Brevo for `ORDER_EMAIL_FROM`
- [ ] Update coupon codes in `packages/core/src/coupons.ts`
- [ ] Run `pnpm db:push` (creates `analytics_events`)
- [ ] Test paid order → cancel → "Refund via Cashfree" in the Cashfree sandbox

## Known gaps

- Stock is taken when an order is placed and returned on cancel; set real counts in admin.
- Single admin account (no multi-user roles).
- Cart is per-device (`localStorage`), not synced to the account.
