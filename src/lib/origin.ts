// Same-origin guard for state-changing API routes.
//
// These endpoints are only ever meant to be called by our own storefront via
// `fetch`. Browsers always attach an `Origin` header to cross-origin (and
// same-origin) POSTs, plus a `Sec-Fetch-Site` Fetch-Metadata header, so we can
// reject requests that originate from another site or from non-browser clients
// (curl, scripts) hammering the endpoint.
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");

  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }

  // No Origin header — fall back to Fetch Metadata. A genuine same-origin fetch
  // sends `same-origin`; cross-site requests and most scripted clients won't.
  return request.headers.get("sec-fetch-site") === "same-origin";
}
