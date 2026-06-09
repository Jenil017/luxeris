import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

// Content-Security-Policy.
// Built to be protective without breaking the storefront's runtime needs:
//  - Cashfree checkout SDK + payment iframe
//  - Vercel Analytics beacon
//  - product images served from Vercel Blob / inline SVG placeholders
//  - admin client-side uploads (browser PUTs the file straight to the Vercel
//    Blob API at vercel.com/api/blob, with presigned/multipart parts going to
//    the *.blob.vercel-storage.com store host) — both must be in connect-src
// `unsafe-inline`/`unsafe-eval` for scripts is only relaxed in development
// (React Fast Refresh). Production keeps a tighter policy.
const csp = [
  `default-src 'self'`,
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"} https://sdk.cashfree.com https://va.vercel-scripts.com`,
  `style-src 'self' 'unsafe-inline'`,
  `img-src 'self' data: blob: https://*.public.blob.vercel-storage.com`,
  `font-src 'self' data:`,
  `connect-src 'self' https://sdk.cashfree.com https://*.cashfree.com https://va.vercel-scripts.com https://vitals.vercel-insights.com https://vercel.com https://*.blob.vercel-storage.com`,
  `frame-src 'self' https://sdk.cashfree.com https://*.cashfree.com`,
  `frame-ancestors 'none'`,
  `base-uri 'self'`,
  `form-action 'self'`,
  `object-src 'none'`,
  `worker-src 'self' blob:`,
  ...(isProd ? [`upgrade-insecure-requests`] : []),
].join("; ");

// Applied to every response — defends against clickjacking, MIME sniffing,
// referrer leakage and unwanted browser features.
const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  { key: "X-DNS-Prefetch-Control", value: "on" },
];

const nextConfig: NextConfig = {
  // Don't advertise the framework (information disclosure).
  poweredByHeader: false,

  images: {
    // Allow the placeholder SVG product art to be served via next/image.
    dangerouslyAllowSVG: true,
    contentDispositionType: "attachment",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    // The image optimizer rejects upstream hosts that resolve to a private IP
    // (SSRF guard). On IPv6/NAT64 dev networks the Blob host resolves to a
    // `64:ff9b::` address that trips this guard, so optimizing uploaded product
    // images fails locally. Relax the guard in dev only; production resolves the
    // Blob host to a public IP, so the protection stays on where it matters.
    dangerouslyAllowLocalIP: !isProd,
    // Allow product images uploaded to Vercel Blob.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
      },
    ],
  },

  async headers() {
    return [
      // Global security headers on every route.
      { source: "/:path*", headers: securityHeaders },
      // The service worker must never be cached, so updates ship immediately,
      // and is allowed to control the whole origin.
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      // Authenticated areas must never be cached by shared/proxy caches.
      {
        source: "/account/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
        ],
      },
      {
        source: "/admin/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
        ],
      },
    ];
  },
};

export default nextConfig;
