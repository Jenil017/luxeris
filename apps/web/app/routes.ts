import { type RouteConfig, index, layout, prefix, route } from "@react-router/dev/routes";

export default [
  // Storefront
  index("routes/home.tsx"),
  route("shop", "routes/shop.tsx"),
  route("products/:slug", "routes/product.tsx"),
  route("about", "routes/about.tsx"),
  route("contact", "routes/contact.tsx"),
  route("privacy", "routes/privacy.tsx"),
  route("terms", "routes/terms.tsx"),
  route("returns", "routes/returns.tsx"),
  route("shipping", "routes/shipping.tsx"),
  route("offline", "routes/offline.tsx"),

  // Cart & checkout
  route("cart", "routes/cart.tsx"),
  route("checkout", "routes/checkout.tsx"),
  route("order-confirmation", "routes/order-confirmation.tsx"),
  route("track-order", "routes/track-order.tsx"),

  // Customer auth & account
  route("login", "routes/login.tsx"),
  route("signup", "routes/signup.tsx"),
  route("forgot-password", "routes/forgot-password.tsx"),
  route("reset-password", "routes/reset-password.tsx"),
  route("account", "routes/account.tsx"),
  route("account/orders/:id", "routes/account-order.tsx"),

  // Admin
  ...prefix("admin", [
    route("login", "routes/admin/login.tsx"),
    layout("routes/admin/layout.tsx", [
      index("routes/admin/dashboard.tsx"),
      route("products", "routes/admin/products.tsx"),
      route("products/new", "routes/admin/product-new.tsx"),
      route("products/:id", "routes/admin/product-edit.tsx"),
      route("orders", "routes/admin/orders.tsx"),
      route("orders/:id", "routes/admin/order-detail.tsx"),
      route("customers", "routes/admin/customers.tsx"),
    ]),
  ]),

  // Resource routes (SEO / PWA)
  route("sitemap.xml", "routes/sitemap.ts"),
  route("robots.txt", "routes/robots.ts"),
  route("llms.txt", "routes/llms.ts"),
  route("manifest.webmanifest", "routes/manifest.ts"),

  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
