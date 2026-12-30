import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { auth } from "./routes/auth";
import { account } from "./routes/account";
import { checkout } from "./routes/checkout";
import { admin } from "./routes/admin";
import { config } from "./routes/config";
import { inventory } from "./routes/inventory";
import { events } from "./routes/events";
import { notificationRoutes } from "./routes/notifications";
import { adminShipping, shipping } from "./routes/shipping";
import type { AppEnv, Ctx } from "./lib";

// Admin endpoints answer only the admin app's origin; storefront endpoints only
// the storefront's. Token refresh/logout serve both. Auth is a bearer header
// (no cookies), so credentials mode is never needed.
const isAdminPath = (path: string) => path.startsWith("/admin") || path.startsWith("/auth/admin");
const SHARED_PATHS = new Set(["/auth/refresh", "/auth/logout"]);
const origins = (list: string) => list.split(",").map((o) => o.trim()).filter(Boolean);

function allowedOrigins(c: Ctx): string[] {
  if (SHARED_PATHS.has(c.req.path)) return [...origins(c.env.WEB_ORIGIN), ...origins(c.env.ADMIN_ORIGIN)];
  return isAdminPath(c.req.path) ? origins(c.env.ADMIN_ORIGIN) : origins(c.env.WEB_ORIGIN);
}

const app = new Hono<AppEnv>()
  .use(secureHeaders())
  .use(
    cors({
      origin: (origin, c: Ctx) => (allowedOrigins(c).includes(origin) ? origin : null),
      allowMethods: ["GET", "POST", "DELETE"],
      allowHeaders: ["Authorization", "Content-Type"],
      maxAge: 86400,
    }),
  )
  // CORS only stops browsers from reading responses; also refuse the request
  // server-side when a browser sends it from the wrong site.
  .use(async (c, next) => {
    const origin = c.req.header("origin");
    if (origin && isAdminPath(c.req.path) && !allowedOrigins(c).includes(origin)) {
      return c.json({ error: "Not found" }, 404);
    }
    await next();
  })
  .get("/health", (c) => c.json({ ok: true }))
  .route("/auth", auth)
  .route("/account", account)
  .route("/admin", admin)
  .route("/admin", adminShipping)
  .route("/admin", config)
  .route("/admin", inventory)
  .route("/admin", notificationRoutes)
  .route("/", checkout)
  .route("/", events)
  .route("/", shipping)
  .notFound((c) => c.json({ error: "Not found" }, 404))
  .onError((err, c) => {
    // Never expose internals; log for `wrangler tail`.
    console.error(JSON.stringify({ msg: "unhandled", path: c.req.path, error: String(err) }));
    return c.json({ error: "Something went wrong. Please try again." }, 500);
  });

export type AppType = typeof app;
export default app;
