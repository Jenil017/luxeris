# Luxeris — agent notes

pnpm + Turborepo monorepo, all on Cloudflare Workers. Decisions and their reasons: `docs/DECISIONS.md`.

| Path | What |
|---|---|
| `apps/web` | Storefront — React Router v8 framework mode, SSR on Workers (`lux-web`) |
| `apps/admin` | Admin panel — Vite SPA, static assets on its own Worker (`lux-admin`) |
| `apps/api` | Hono API worker (`lux-api`) — the only authorization boundary |
| `packages/core` | Domain logic, Drizzle schema (Turso/libSQL), server-only helpers |
| `packages/ui` | Browser API client, session store, shared React pieces, theme CSS |

Checks: `pnpm typecheck`, `pnpm lint`, `pnpm build` (turbo, from the repo root). Schema: `pnpm db:push` (ask first). React Router docs ship in `apps/web/node_modules/react-router/docs/`.

## Invariants (each one broke once)
- **Correlated subqueries name the outer column explicitly** (`sql.raw('"users"."id"')`). Inside a select-field `sql` template Drizzle renders columns unqualified, so `${orders.userId} = ${users.id}` became `"user_id" = "id"` and resolved both against `orders` — customer order counts came back wrong.
- **Never remove-then-set the auth key in web storage.** Other tabs receive the removal as its own storage event and treat it as a sign-out; this bounced a second tab to /login mid-refresh. Overwrite in place (`packages/ui/src/session.ts`).
- **Never refresh tokens outside `packages/ui/src/api.ts`.** It is single-flight + Web-Locked; a second refresh with the old token is a replay and ends the session.
- **libSQL does not reliably fire `ON DELETE CASCADE`.** Delete children explicitly, or soft-delete (products).
- **Client code never imports `@lux/core/db`, `session`, `audit` or other server-only modules.** Client-safe: `format`, `orders`, `products`, `types`, `coupons`, `store`, `masters`; server-only readers of those: `settings`; `site` only in the web app (it reads `process.env.SITE_URL`, which only web's vite `define` inlines; importing it blanked the admin once).
- **`process.env.SITE_URL` is inlined at build time in the web app** (vite `define`); the API reads it at runtime from wrangler vars. Keep them equal per environment.
- **Admin list totals come from the API's first page** (`total`), never from summing loaded rows.
