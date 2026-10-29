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
