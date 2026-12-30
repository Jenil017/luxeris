# Go-live: Cashfree + Shiprocket

Everything is built. What's left is accounts, keys and four commands. Do the steps in order.
`<api>` below = the API worker URL (now `https://lux-api.jpmsarvaiya645.workers.dev`, or your own domain later).

## 1. Database (once)

New columns: `orders.ship_order_id`, `shipment_id`, `label_url`, `pickup_at`, `shipment_status`, the `orders_tracking_idx` index, and `products.weight_grams` (default 300 g). There is also the `analytics_events` table from D-7. All of these are additive and nullable/defaulted, so no existing data changes.

```bash
pnpm db:push
```

Dev and prod share one database, so this applies to both. After it, open each product in admin and set the **Packed weight**. It decides the courier slab.

## 2. Cashfree (payments)

1. **KYC + activation**: Cashfree dashboard → complete business KYC (sole proprietorship: PAN, bank account, GST if registered). Production keys appear only after activation.
2. **Sandbox test first**: keep `CASHFREE_ENV=sandbox` with Test-mode keys in `apps/api/.dev.vars`, then place an online order on localhost with Cashfree's test cards/UPI. Check:
   - the order shows **Paid** in admin;
   - cancelling it in admin, then **Refund via Cashfree**, shows Refunded. Cashfree only accepts refund calls from whitelisted IPs (403 `ip_not_whitelisted`): for this local test add your machine's public IP under Test mode → Developers → IP Whitelisting.
   - **Refunds in production:** the API runs on Workers, which has no fixed outbound IP, so the admin "Refund via Cashfree" button will be refused live. Refund from the Cashfree dashboard (Transactions → Orders → the order → Refund), then press **Record it** on the order in admin.
3. **Whitelist the store domain**: Developers → Whitelisting → add the storefront domain (`lux-web…workers.dev` or your own). Production checkout refuses un-whitelisted domains.
4. **Webhook**: Developers → Webhooks → add `<api>/webhooks/cashfree`, select Payment events. The signature is checked with your secret key; there is no extra token.
5. **Production keys** (Developers → API Keys, Live mode):
   ```bash
   cd apps/api
   wrangler secret put CASHFREE_APP_ID
   wrangler secret put CASHFREE_SECRET_KEY
   ```
   In `apps/api/wrangler.jsonc` set `"CASHFREE_ENV": "production"`.

## 3. Shiprocket (courier)

Shiprocket has **no sandbox**. Every booking is real and charged to the wallet.

1. **Account + KYC**, then recharge the wallet (minimum ₹500).
2. **Pickup address**: Settings → Pickup Addresses → add the Bhavnagar address. Note its **nickname** exactly, and verify the phone OTP.
3. **API user**: Settings → API → Configure → Create API User. It needs an email **different** from your Shiprocket login; give it the Orders + Courier modules. Its password goes in `SHIPROCKET_PASSWORD`.
4. **Webhook**: Settings → API → Webhooks:
   - URL `<api>/webhooks/tracking`;
   - pick any long random string as the token (e.g. `openssl rand -hex 24`) and enter it in the token field (sent as `x-api-key`).

   The URL must not contain "shiprocket", "sr" or "kr", which is why the path is `/tracking`.
5. Secrets and vars:
   ```bash
   cd apps/api
   wrangler secret put SHIPROCKET_EMAIL          # the API user's email
   wrangler secret put SHIPROCKET_PASSWORD
   wrangler secret put SHIPROCKET_WEBHOOK_TOKEN  # same string as step 4
   ```
   In `apps/api/wrangler.jsonc` → `vars`:
   - `SHIPROCKET_PICKUP_LOCATION`: the nickname;
   - `SHIPROCKET_PICKUP_PINCODE`: its 6-digit pincode.

Until all five are set, the admin Courier panel says "not connected" and you ship by hand (courier + tracking in the status form), exactly as before.

## 4. Deploy

```bash
pnpm typecheck && pnpm lint && pnpm build
pnpm deploy          # api, web, admin workers
```

## 5. First real order (smoke test)

1. Place a small COD order to your own address.
2. In admin, open the order → Courier → **Compare couriers** → book the cheapest.
   - Expect: status becomes Packed, AWB shown, **Shipping label** opens a PDF.
   - The COD amount on Shiprocket must equal the order total; the API refuses to book if it doesn't.
3. **Cancel courier** before pickup: the wallet is credited and the order stays open. Book again.
4. When the courier scans the parcel, the webhook moves the order to Shipped → Out for delivery → Delivered and emails the customer. If tracking doesn't move, check `wrangler tail lux-api`.

## Env reference

| Worker | Name | Kind | Value |
|---|---|---|---|
| api | `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | secret | Turso |
| api | `AUTH_SECRET` | secret | random 32+ chars |
| api | `ADMIN_EMAIL`, `ADMIN_PASSWORD` | secret | admin login |
| api | `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY` | secret | Cashfree live keys |
| api | `CASHFREE_ENV` | var | `production` |
| api | `BREVO_API_KEY`, `ORDER_EMAIL_FROM`, `ORDER_EMAIL_BCC` | secret | Brevo |
| api | `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_WEBHOOK_TOKEN` | secret | Shiprocket API user + your token |
| api | `SHIPROCKET_PICKUP_LOCATION`, `SHIPROCKET_PICKUP_PINCODE` | var | pickup nickname + pincode |
| api | `SITE_URL`, `WEB_ORIGIN`, `ADMIN_ORIGIN`, `R2_PUBLIC_URL` | var | already set |
| api | `VAPID_PRIVATE_KEY` | secret | admin web push; pairs with `VAPID_PUBLIC_KEY` |
| api | `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` | var | set in `wrangler.jsonc` |
| web | `SITE_URL`, `VITE_API_URL`, `VITE_MEDIA_URL`, `VITE_CF_BEACON_TOKEN` | `.env.production` (build time) | already set; `SITE_URL` must equal the API's |
| admin | `VITE_API_URL`, `VITE_STORE_URL`, `VITE_MEDIA_URL` | `.env.production` (build time) | already set |

Moving to your own domain later means changing `SITE_URL` / `WEB_ORIGIN` / `ADMIN_ORIGIN` (api), the web and admin `.env.production` files, the Cashfree domain whitelist, and both webhook URLs.
