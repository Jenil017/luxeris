# Hosting Luxeris for free ($0/month)

This guide walks you through deploying the Luxeris storefront to production
**without paying for hosting** — frontend, backend (API routes / server actions),
and database all on free tiers.

The app is built so this works cleanly: it's a single Next.js 16 app, the
database driver (`@neondatabase/serverless`) talks over HTTP so it runs on
serverless platforms, and payments/email **degrade gracefully** — the store boots
in demo mode with zero third‑party keys.

---

## The free stack at a glance

| Layer | Service | Free tier (enough for a launch) | Needed? |
| --- | --- | --- | --- |
| App hosting (Next.js) | **Vercel** Hobby | 100 GB bandwidth/mo, serverless functions, auto HTTPS, CI on every push | **Required** |
| Database (Postgres) | **Neon** Free | 0.5 GB storage, autosuspend when idle, branching | **Required** |
| Domain | `your‑app.vercel.app` | Free subdomain with HTTPS | Optional (custom domain costs ~₹800/yr) |
| Order emails | **Resend** Free | 100 emails/day, 3,000/mo (needs a verified domain) | Optional |
| Payments | **Cashfree** | No hosting cost; per‑transaction fee only | Optional (demo mode works without) |
| Analytics | **Vercel Analytics** | Included on Hobby | Already wired in |

> **Honesty note on "free":** Vercel's **Hobby** plan is for **non‑commercial**
> use per their Terms. It's perfect for a demo, portfolio, staging, or testing
> real payments in sandbox. The moment you take **real money from real customers**
> you're commercial and should either upgrade to Vercel Pro (~$20/mo) **or** use a
> free tier that permits commercial use — see [Alternatives](#alternatives-also-free).
> Neon, Resend, and Cashfree free tiers all allow commercial use.

---

## What you need before starting

- A **GitHub** account (free) — Vercel deploys from a Git repo.
- This project pushed to a GitHub repo (steps below).
- ~15 minutes.

You do **not** need a credit card for Vercel Hobby or Neon Free.

---

## Step 1 — Create the free database (Neon)

1. Sign up at <https://neon.tech> (free, no card).
2. Create a project → pick a region close to your customers (e.g. *AWS ap‑south‑1
   / Singapore* for India).
3. Copy the **connection string** — it looks like:
   ```
   postgresql://user:password@ep-xxxx.ap-south-1.aws.neon.tech/neondb?sslmode=require
   ```
   Keep it handy; this is your `DATABASE_URL`.

> Neon's free DB **autosuspends** after a few minutes idle and wakes on the next
> query (a small one‑time delay). The app's HTTP driver handles this fine.

---

## Step 2 — Generate your secrets

You need an `AUTH_SECRET` (signs login cookies) and an admin password.

**On Windows (PowerShell):**
```powershell
# AUTH_SECRET — a 32-byte random base64 string
$b = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Fill($b)
[Convert]::ToBase64String($b)
```

**On macOS/Linux:**
```bash
openssl rand -base64 32
```

Pick a strong `ADMIN_PASSWORD` too. You'll use these in Steps 4 and 5.

---

## Step 3 — Push the project to GitHub

From the project folder (`D:\lux-ecom`):

```powershell
git add -A
git commit -m "Prepare for deploy"
# create an empty repo on github.com first, then:
git remote add origin https://github.com/<you>/lux-ecom.git
git branch -M main
git push -u origin main
```

> `.env.local` is git‑ignored — your secrets are **not** pushed. Good.

---

## Step 4 — Deploy to Vercel (free Hobby)

1. Go to <https://vercel.com/new> and sign in with GitHub.
2. **Import** your `lux-ecom` repo. Vercel auto‑detects Next.js — leave the build
   settings at their defaults.
3. Before clicking Deploy, open **Environment Variables** and add the values from
   Step 5 below (you can also add them after the first deploy under
   *Project → Settings → Environment Variables*, then redeploy).
4. Click **Deploy**. In ~1–2 min you get a live URL like
   `https://lux-ecom.vercel.app`.

Every future `git push` to `main` auto‑deploys.

---

## Step 5 — Environment variables (set these in Vercel)

Add these under *Project → Settings → Environment Variables* (apply to
**Production**, and Preview if you want PR previews):

| Variable | Required | Value |
| --- | --- | --- |
| `DATABASE_URL` | ✅ | Neon connection string from Step 1 |
| `AUTH_SECRET` | ✅ | Random string from Step 2 |
| `ADMIN_EMAIL` | ✅ | Your admin login email |
| `ADMIN_PASSWORD` | ✅ | Your admin login password |
| `CASHFREE_APP_ID` | ⬜ | Cashfree app id (omit → **demo mode**) |
| `CASHFREE_SECRET_KEY` | ⬜ | Cashfree secret (server‑only, never exposed) |
| `CASHFREE_ENV` | ⬜ | `sandbox` while testing, `production` when live |
| `RESEND_API_KEY` | ⬜ | Resend key for order emails |
| `ORDER_EMAIL_FROM` | ⬜ | e.g. `orders@yourdomain.com` (verified in Resend) |
| `ORDER_EMAIL_BCC` | ⬜ | Optional address to BCC every order |

> **Minimum to go live:** just the four ✅ rows. Without Cashfree keys, checkout
> runs in **demo mode** (simulates a successful payment) so you can test the full
> flow end‑to‑end for free. COD always works.

---

## Step 6 — Create the tables & seed the catalog

Drizzle migrations run from **your machine** against the production Neon DB (a
one‑time setup). Point your local `.env.local` at the Neon URL, then:

```powershell
# In D:\lux-ecom, with DATABASE_URL set to the Neon string in .env.local
npm install
npm run db:push    # create the tables in Neon
npm run db:seed    # load the 8 starter products (run once)
```

Verify with `npm run db:studio` (opens Drizzle Studio in your browser).

> The app reads products from the DB, so **`db:push` + `db:seed` are required** or
> the shop will be empty. After this, manage products live from `/admin`.

---

## Step 7 — Verify it's live

1. Open `https://your-app.vercel.app` — the storefront should load with products.
2. Add to cart → checkout with **COD** or **demo payment** → you should land on
   the order‑confirmation page.
3. Sign in to the admin at `https://your-app.vercel.app/admin/login` using your
   `ADMIN_EMAIL` / `ADMIN_PASSWORD`. You should see the new order.

That's a fully working store on **$0/month**.

---

## Optional free add‑ons

### Order confirmation emails (Resend — free)
1. Sign up at <https://resend.com> and **verify a domain** (free; required to send
   from your own address). A subdomain like `mail.yourdomain.com` works.
2. Add `RESEND_API_KEY` and `ORDER_EMAIL_FROM` in Vercel, redeploy.
3. Without these, emails are silently skipped — nothing breaks.

> No custom domain yet? Resend gives you a sandbox `onboarding@resend.dev` sender
> for testing, but it can only email **your own** address — fine for a trial.

### Real payments (Cashfree)
Cashfree itself is free to set up; you only pay a small per‑transaction fee on
successful payments. Get sandbox keys at <https://merchant.cashfree.com/>
(*Developers → API Keys*), set `CASHFREE_ENV=sandbox`, test, then switch to
`production` keys when ready. The server re‑verifies every payment is **PAID** and
matches the amount before saving the order.

### Custom domain (small yearly cost, not free)
A `.vercel.app` subdomain is free forever. A real domain (e.g. `luxeris.in`) costs
~₹700–900/year from any registrar — then add it in *Vercel → Settings → Domains*
(HTTPS is automatic). Free domain providers (Freenom etc.) are effectively dead and
not recommended for a real store. After pointing a domain, update `SITE.url` in
`src/lib/site.ts`.

---

## Free‑tier limits & gotchas

- **Vercel Hobby is non‑commercial** — see the note at the top. Fine for
  demo/staging/sandbox; upgrade or switch hosts for real sales.
- **Neon autosuspend** — first request after idle has a brief wake‑up delay. The
  free tier is 0.5 GB storage — plenty for thousands of orders.
- **Cold starts** — serverless functions may take ~1s on the first hit after idle.
- **Run migrations against prod yourself** — there's no auto‑migrate on deploy;
  re‑run `npm run db:push` locally whenever you change `src/lib/db/schema.ts`.
- **Secrets live only in Vercel + your local `.env.local`** — never commit them.
  Rotate the Neon URL and `AUTH_SECRET` if they ever leak.

---

## Alternatives (also free)

If you want a free tier that **permits commercial use**, or just prefer another
host, the same project deploys to these. Keep **Neon** as the database in all cases.

| Host | Free tier | Notes for this app |
| --- | --- | --- |
| **Netlify** | 100 GB bandwidth/mo; commercial use allowed | Import the GitHub repo; auto‑detects Next.js. Same env vars. Closest drop‑in to Vercel. |
| **Cloudflare Pages/Workers** | Generous free tier; commercial use allowed | Needs the `@opennextjs/cloudflare` adapter; a bit more setup. Great performance + cost. |
| **Render** | Free web service | Spins down after ~15 min idle → slow first request. Works but cold starts are noticeable. |

The flow is identical everywhere: connect the Git repo → set the env vars from
Step 5 → run `db:push` + `db:seed` once against Neon → deploy.

---

## Cost summary

| Scenario | Monthly cost |
| --- | --- |
| Demo / portfolio / sandbox testing on Vercel + Neon | **$0** |
| Live store, low traffic, commercial‑friendly free host (Netlify/Cloudflare) + Neon | **$0** + payment fees only |
| Live store on Vercel Pro (recommended once selling) | ~$20/mo + payment fees |
| Add a custom domain | ~₹700–900/year |

Everything in this app — the storefront, admin, accounts, orders, and payments —
runs on the free tiers above. You only start paying when you outgrow them or want
a commercial‑grade host and your own domain.
