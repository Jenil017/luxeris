import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth";

// Renamed from `middleware.ts` — in Next.js 16 the `middleware` file convention
// is deprecated in favour of `proxy` (and now defaults to the Node.js runtime).
// This is only a first-line redirect guard; every admin server action/page also
// re-checks the session server-side (defense in depth).
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  // Admin area — require an admin session (login page is public).
  if (pathname.startsWith("/admin")) {
    if (pathname === "/admin/login") return NextResponse.next();
    if (!session || session.role !== "admin") {
      const url = req.nextUrl.clone();
      url.pathname = "/admin/login";
      return NextResponse.redirect(url);
    }
  }

  // Customer-only areas — require any logged-in session. Checkout/payment is
  // gated too (like Amazon/Flipkart): you must sign in before paying.
  if (pathname.startsWith("/account") || pathname.startsWith("/checkout")) {
    if (!session) {
      const url = req.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/account/:path*", "/checkout/:path*"],
};
