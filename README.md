# Luxeris storefront

A full e-commerce storefront for **Luxeris** — skincare, haircare, home care &
wellness — built with Next.js. Category filtering, a persistent cart, orders
saved to Postgres, and checkout with **Cashfree** (online payments) plus
**Cash on Delivery** — designed for India.

> Product copy, pricing and images are **placeholders**, structured so you can
> swap in real content easily (see [Customising](#customising)).

---

## Tech stack

- **Next.js 16** (App Router) + **React 19** + **TypeScript**
- **Tailwind CSS v4** (CSS-first theme tokens)
- **Fraunces** + **Hanken Grotesk** type pairing (via `next/font`)
- **Cashfree** for payments (server order creation + server-side PAID verification)
- **Neon Postgres + Drizzle ORM** for order persistence
- **zod** for API input validation
- Cart state in React Context, persisted to `localStorage`

## Getting started

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

The store runs out of the box in **demo mode** — checkout simulates a
successful payment so you can test the entire flow without any keys.

### Enable real payments (Cashfree)

1. Sign up at <https://merchant.cashfree.com/> and get your API keys
   (Developers → API Keys). Use the **sandbox** keys while testing.
2. Copy the env template and fill it in:
   ```bash
   cp .env.example .env.local
   ```
   ```env
   CASHFREE_APP_ID=your_app_id
   CASHFREE_SECRET_KEY=your_secret_key
   CASHFREE_ENV=sandbox        # switch to "production" when live
   ```
3. Restart `npm run dev`. Checkout opens the Cashfree payment modal
   (UPI, cards, net banking, wallets). After payment, the server **re-checks
   the order status with Cashfree (must be PAID) and re-verifies the amount**
   before saving the order.

> `CASHFREE_SECRET_KEY` is **server-only** — never sent to the browser.

### Order confirmation emails (optional — Brevo)

Set `BREVO_API_KEY`, `ORDER_EMAIL_FROM` (e.g. `Luxeris <orders@yourdomain.com>`),
and optionally `ORDER_EMAIL_BCC` in `.env.local`. Brevo's free tier is 300
emails/day. Verify your sender email/domain in Brevo for deliverability. When the
key is present, a confirmation email is sent after each order (non-blocking);
without it, this is silently skipped.

## Database & orders (Neon Postgres + Drizzle)

Orders are persisted to **Postgres** (Neon) via **Drizzle ORM**.

The database holds **products, variants, customers, addresses, and orders**.

1. Create a free database at <https://neon.tech> and copy its connection string.
2. Put it in `.env.local` as `DATABASE_URL=...`.
3. Create the tables and seed the starter catalog:
   ```bash
   npm run db:push    # create/update tables
   npm run db:seed    # load the 8 starter products (run once)
   ```

How it works:

- On checkout (COD, Cashfree, or demo), the browser calls **`POST /api/orders`**.
- That route **recomputes every price from the catalog** (never trusts the
  client), re-validates the coupon, and for Cashfree **re-checks the payment
  status (must be PAID) and amount** before saving an `orders` row +
  `order_items` rows and returning the order reference.
- View orders at **`/admin/orders?key=YOUR_ADMIN_KEY`** (revenue + order list).

Schema lives in `src/lib/db/schema.ts`; the client is `src/lib/db/index.ts`.
Run `npm run db:studio` to browse data in Drizzle Studio.

> Not yet wired: inventory decrement on purchase — see next steps below.

## Scripts

| Command           | Description                          |
| ----------------- | ------------------------------------ |
| `npm run dev`     | Start the dev server                 |
| `npm run build`   | Production build                     |
| `npm run start`   | Serve the production build           |
| `npm run lint`    | Run ESLint                           |
| `npm run db:push` | Push the Drizzle schema to Postgres  |
| `npm run db:seed` | Seed the starter product catalog     |
| `npm run db:studio` | Open Drizzle Studio (data browser) |

## Project structure

```
src/
├─ app/
│  ├─ page.tsx                 # Homepage (hero, bestsellers, categories, FAQ…)
│  ├─ shop/                    # Catalog with category filters
│  ├─ products/[slug]/         # Product detail pages (SSG)
│  ├─ cart/  checkout/         # Cart + checkout (Cashfree / COD)
│  ├─ order-confirmation/      # Success page
│  ├─ admin/orders/            # Admin order list (key-gated)
│  ├─ about/  contact/  …      # Static + policy pages
│  └─ api/
│     ├─ cashfree/order/       # Create Cashfree payment order (demo-safe)
│     └─ orders/               # Verify payment + save order to Postgres
├─ components/                 # Header, Footer, CartDrawer, ProductCard, etc.
└─ lib/
   ├─ products.ts              # ← all product data
   ├─ pricing.ts               # Authoritative server-side price calc
   ├─ cashfree.ts  email.ts    # Payment + email helpers
   ├─ db/                      # Drizzle schema + client
   └─ reviews.ts faqs.ts coupons.ts site.ts
public/products/<slug>/        # Real product photos (one folder per product)
```

## Customising

Almost everything you'll edit day-to-day lives in two places:

- **Products, prices, variants, marketplace links** → `src/lib/products.ts`
  Each product lists its Amazon/Flipkart URLs (shown as "Also on" badges). The
  original source listings are documented at the top of the file — **verify the
  mapping** and adjust prices/copy to your real values.
- **Product images** → `public/products/<slug>/1.jpg …`
  These are the **real product photos** pulled from your Flipkart listings
  (one folder per product, used as a gallery on the product page). Swap in your
  own higher-res shots by replacing the files — keep the same paths, or update
  the `image` / `gallery` fields in `products.ts`. JPG/PNG/WebP are optimised by
  `next/image`.

Content lives in dedicated files so you don't have to touch components:

- **Reviews** → `src/lib/reviews.ts` (per product + homepage testimonials)
- **FAQs** → `src/lib/faqs.ts` (general + per-category)
- **Coupon codes** → `src/lib/coupons.ts` (e.g. `WELCOME10`, `FREESHIP`)
- **Site config** → `src/lib/site.ts` (domain, WhatsApp number, email) — used by
  the floating WhatsApp button, SEO metadata and JSON-LD.

Other quick edits:

- **Brand palette / fonts** → `src/app/globals.css` (`@theme` tokens) and
  `src/app/layout.tsx` (fonts). Palette is white/cream/green with pomegranate as
  a minor accent.
- **Free-shipping threshold** → search for `FREE_SHIP_THRESHOLD`.
- **Stock levels** → `stock` field per product in `products.ts` (drives the
  In-stock / "Only N left" / Out-of-stock states).
- **Before/After section** → `src/app/page.tsx` (placeholder tiles ready for your
  real before/after photos).
- **Contact form** → `src/components/contact-form.tsx` currently shows a success
  message only; wire it to an email service or API route before launch.

## Admin dashboard

Sign in at **`/admin/login`** with `ADMIN_EMAIL` / `ADMIN_PASSWORD` (from
`.env.local`). The dashboard (`/admin`) lets you:

- **Dashboard** — revenue, order/product/customer counts, recent orders, low stock.
- **Products** — create / edit / delete products (price, stock, images, variants,
  description, etc.). Changes go live immediately (the storefront reads the DB).
- **Orders** — view every order and update its status (packed / shipped / …).
- **Customers** — registered customers with order counts & total spent.

Auth uses a signed session cookie (`AUTH_SECRET`). Login is guarded by middleware.

## Order tracking

Orders use a simple **sequential order number** (e.g. `#1024`) — no random codes.

- **Customers** track at **`/track-order`** (enter order number + email; logged-in
  customers see their own orders automatically, and from the account page).
- **Admins** open an order at **`/admin/orders/<id>`** and move it through
  **Confirmed → Packed → Shipped → Out for Delivery → Delivered** (or Cancelled),
  optionally adding a **courier + tracking number + note**. Each change is recorded
  as a timeline event the customer sees on the tracking page.

## Customer accounts

Customers can **sign up / log in** (`/signup`, `/login`) and visit **`/account`**
to manage saved addresses and view order history. Checkout pre-fills from their
default address, and orders placed while logged in are linked to the account.
Guest checkout still works without an account.

## Deploy to Vercel

1. Push this folder to a Git repo (GitHub/GitLab/Bitbucket).
2. Import the repo at <https://vercel.com/new>.
3. Add the environment variables in the Vercel project settings:
   `DATABASE_URL`, `AUTH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`,
   `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_ENV`, and (optional)
   `RESEND_API_KEY` / `ORDER_EMAIL_FROM`.
4. Deploy. Next.js is detected automatically — no extra config needed.

## What's included

Homepage (hero, bestsellers, categories, before/after, testimonials, benefits,
FAQ) · Shop with category filters · Product pages with image gallery, variants,
stock status, reviews, FAQ, related products & JSON-LD · Cart + slide-in drawer ·
Checkout with **Cashfree** + COD + coupon codes · **Orders saved to Postgres** ·
Admin orders dashboard · Order confirmation + email · Track Order · About ·
Contact · Shipping / Returns / Privacy / Terms · WhatsApp button · sitemap/robots.

## Before you go live — checklist

- [ ] Set your domain, WhatsApp number & email in `src/lib/site.ts`
- [ ] Replace placeholder prices & product copy in `src/lib/products.ts`
- [ ] Swap in your own product photos under `public/products/<slug>/`
- [ ] Add real before/after photos on the homepage
- [ ] Replace placeholder reviews in `src/lib/reviews.ts` with real ones
- [ ] Review & finalise legal text (Shipping/Returns/Privacy/Terms)
- [ ] Add real Cashfree **production** keys + set `CASHFREE_ENV=production`
- [ ] Rotate the Neon `DATABASE_URL` and set a strong `ADMIN_KEY`
- [ ] (Optional) add `RESEND_API_KEY` + verified domain for order emails
- [ ] Update coupon codes in `src/lib/coupons.ts`
- [ ] Wire the contact form to a real inbox/service

## Notes & next steps

This storefront handles browsing, cart and payment capture. For a complete
operation you'll likely want to add:

- **Order persistence** — save orders (and the verified payment id) to a
  database in the `verify` route, then send a confirmation email.
- **Inventory / stock** — currently every product is always purchasable.
- **Auth & order history** — optional customer accounts.
- **Analytics** — e.g. Vercel Analytics or GA4.
