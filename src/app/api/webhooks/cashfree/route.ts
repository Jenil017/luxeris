import { NextResponse } from "next/server";
import { verifyCashfreeWebhook } from "@/lib/cashfree";
import { finalizeCashfreeOrder } from "@/lib/order-create";

// Cashfree → us. Fires when a payment succeeds, independent of the customer's
// browser, so an order is recorded even if they close the tab right after
// paying. Configure the URL + events in the Cashfree dashboard
// (Developers → Webhooks). Cashfree signs with your SECRET KEY — no extra secret.
export async function POST(request: Request) {
  // Raw body is required to verify the signature (must match byte-for-byte).
  const raw = await request.text();
  const signature = request.headers.get("x-webhook-signature") ?? "";
  const timestamp = request.headers.get("x-webhook-timestamp") ?? "";

  if (!verifyCashfreeWebhook(raw, timestamp, signature)) {
    return new NextResponse("invalid signature", { status: 401 });
  }

  let body: {
    type?: string;
    data?: {
      order?: { order_id?: string };
      payment?: { payment_status?: string };
    };
  };
  try {
    body = JSON.parse(raw);
  } catch {
    return new NextResponse("ok", { status: 200 });
  }

  const orderId = body?.data?.order?.order_id;
  const isSuccess =
    body?.type === "PAYMENT_SUCCESS_WEBHOOK" ||
    body?.data?.payment?.payment_status === "SUCCESS";

  if (orderId && isSuccess) {
    const result = await finalizeCashfreeOrder(orderId);
    // Only ask Cashfree to retry on genuine transient server errors. For
    // already-created / unknown / not-yet-paid, acknowledge so it stops retrying.
    if (!result.ok && result.status >= 500) {
      return new NextResponse("retry", { status: 500 });
    }
  }

  // Acknowledge everything else (refunds, disputes, unmapped events) with 200
  // so Cashfree doesn't keep retrying.
  return new NextResponse("ok", { status: 200 });
}
