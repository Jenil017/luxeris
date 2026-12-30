import { createRequestHandler } from "react-router";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

const isProd = import.meta.env.PROD;
const apiOrigin = import.meta.env.VITE_API_URL ?? "";
const mediaOrigin = import.meta.env.VITE_MEDIA_URL ?? "";

// Content-Security-Policy. Tight by default; opened only for what the store
// needs: Cashfree checkout SDK + payment iframe, the API worker, R2 product
// media, and the Cloudflare Web Analytics beacon. 'unsafe-inline' scripts are
// required by React Router's inline hydration data. Because auth tokens live in
// web storage, this policy is the main XSS defence — keep it strict.
const csp = [
  `default-src 'self'`,
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"} https://sdk.cashfree.com https://static.cloudflareinsights.com`,
  `style-src 'self' 'unsafe-inline'`,
  `img-src 'self' data: blob: ${mediaOrigin}`.trim(),
  `font-src 'self' data:`,
  `connect-src 'self' ${apiOrigin} https://sdk.cashfree.com https://*.cashfree.com https://cloudflareinsights.com${isProd ? "" : " ws: http://localhost:*"}`,
  `frame-src 'self' https://sdk.cashfree.com https://*.cashfree.com`,
  `frame-ancestors 'none'`,
  `base-uri 'self'`,
  // The Cashfree SDK form-posts into its iframe (…/pg/view/sessions/checkout).
  `form-action 'self' https://*.cashfree.com`,
  `object-src 'none'`,
  `worker-src 'self' blob:`,
  ...(isProd ? [`upgrade-insecure-requests`] : []),
].join("; ");

const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy": csp,
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), browsing-topics=()",
};

export default {
  async fetch(request) {
    const response = await requestHandler(request);
    const headers = new Headers(response.headers);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
} satisfies ExportedHandler<Env>;
