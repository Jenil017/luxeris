import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { auth } from "./routes/auth";
import { account } from "./routes/account";
import { checkout } from "./routes/checkout";
import { admin } from "./routes/admin";
import type { AppEnv, Ctx } from "./lib";

const app = new Hono<AppEnv>()
  .use(secureHeaders())
  .use(
    cors({
      // Storefront origin(s), comma-separated in WEB_ORIGIN. Auth is a bearer
      // header (no cookies), so credentials mode is not needed.
      origin: (origin, c: Ctx) =>
        c.env.WEB_ORIGIN.split(",").map((o) => o.trim()).includes(origin) ? origin : null,
      allowMethods: ["GET", "POST", "DELETE"],
      allowHeaders: ["Authorization", "Content-Type"],
      maxAge: 86400,
    }),
  )
  .get("/health", (c) => c.json({ ok: true }))
  .route("/auth", auth)
  .route("/account", account)
  .route("/admin", admin)
  .route("/", checkout)
  .notFound((c) => c.json({ error: "Not found" }, 404))
  .onError((err, c) => {
    // Never expose internals; log for `wrangler tail`.
    console.error(JSON.stringify({ msg: "unhandled", path: c.req.path, error: String(err) }));
    return c.json({ error: "Something went wrong. Please try again." }, 500);
  });

export type AppType = typeof app;
export default app;
