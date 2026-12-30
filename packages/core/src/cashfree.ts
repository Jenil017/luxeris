// Cashfree Payment Gateway (server-side). Uses the 2026-01-01 API (new accounts reject 2023-08-01 with a 401).
// Docs: https://www.cashfree.com/docs/api-reference/payments
import { createHmac, timingSafeEqual } from "node:crypto";

const API_VERSION = "2026-01-01";

function apiBase() {
  return process.env.CASHFREE_ENV === "production"
    ? "https://api.cashfree.com/pg"
    : "https://sandbox.cashfree.com/pg";
}

function headers() {
  return {
    "x-client-id": process.env.CASHFREE_APP_ID ?? "",
    "x-client-secret": process.env.CASHFREE_SECRET_KEY ?? "",
    "x-api-version": API_VERSION,
    "Content-Type": "application/json",
  };
}

export function cashfreeConfigured() {
  return !!(process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY);
}

export function cashfreeMode(): "sandbox" | "production" {
  return process.env.CASHFREE_ENV === "production" ? "production" : "sandbox";
}

export interface CreateOrderParams {
  orderId: string;
  amount: number;
  customer: { name: string; email: string; phone: string };
  returnUrl: string;
}

export async function createCashfreeOrder(params: CreateOrderParams) {
  const res = await fetch(`${apiBase()}/orders`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      order_id: params.orderId,
      order_amount: params.amount,
      order_currency: "INR",
      customer_details: {
        customer_id: params.customer.phone || params.orderId,
        customer_name: params.customer.name,
        customer_email: params.customer.email,
        customer_phone: params.customer.phone,
      },
      order_meta: { return_url: params.returnUrl },
    }),
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Cashfree create-order failed: ${res.status} ${detail}`);
  }
  return (await res.json()) as {
    payment_session_id: string;
    order_id: string;
    order_status: string;
  };
}

export async function getCashfreeOrder(orderId: string) {
  const res = await fetch(`${apiBase()}/orders/${orderId}`, {
    headers: headers(),
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Cashfree get-order failed: ${res.status} ${detail}`);
  }
  return (await res.json()) as {
    order_status: string; // ACTIVE | PAID | EXPIRED | ...
    order_amount: number;
  };
}

type CashfreePayment = { cf_payment_id?: string | number; payment_status?: string };

/** Payment attempts on an order (SUCCESS | PENDING | FAILED | USER_DROPPED | ...); null if Cashfree can't be reached. */
export async function getCashfreePayments(orderId: string): Promise<CashfreePayment[] | null> {
  try {
    const res = await fetch(`${apiBase()}/orders/${orderId}/payments`, { headers: headers() });
    if (!res.ok) return null;
    return (await res.json()) as CashfreePayment[];
  } catch {
    return null;
  }
}

/** Returns the successful cf_payment_id for an order, if any. */
export async function getCashfreePaymentId(orderId: string): Promise<string | null> {
  const success = (await getCashfreePayments(orderId))?.find((p) => p.payment_status === "SUCCESS");
  return success?.cf_payment_id != null ? String(success.cf_payment_id) : null;
}

export type CashfreeRefundStatus = "SUCCESS" | "PENDING" | "CANCELLED" | "ONHOLD";

/**
 * Full refund of a paid order. `refundId` is derived from the order, so a retry
 * can never refund twice: Cashfree rejects a repeated refund_id, and we then
 * read back the refund that already exists.
 */
export async function refundCashfreeOrder(
  orderId: string,
  amount: number,
): Promise<{ ok: true; status: CashfreeRefundStatus; cfRefundId: string } | { ok: false; detail: string }> {
  const refundId = `refund_${orderId}`;
  const res = await fetch(`${apiBase()}/orders/${orderId}/refunds`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ refund_amount: amount, refund_id: refundId, refund_note: "Order cancelled" }),
  });
  const read = res.ok
    ? res
    : await fetch(`${apiBase()}/orders/${orderId}/refunds/${refundId}`, { headers: headers() });
  if (!read.ok) return { ok: false, detail: `${res.status} ${await res.text()}` };
  const r = (await read.json()) as { refund_status: CashfreeRefundStatus; cf_refund_id: string | number };
  return { ok: true, status: r.refund_status, cfRefundId: String(r.cf_refund_id) };
}

/**
 * Verify a Cashfree webhook signature. Cashfree signs the raw request body with
 * your SECRET KEY: signature = base64(HMAC-SHA256(timestamp + rawBody, secret)),
 * sent in the `x-webhook-signature` header alongside `x-webhook-timestamp`.
 * Compare in constant time so we never trust a forged "payment succeeded" call.
 */
export function verifyCashfreeWebhook(
  rawBody: string,
  timestamp: string,
  signature: string,
): boolean {
  const secret = process.env.CASHFREE_SECRET_KEY;
  if (!secret || !timestamp || !signature) return false;
  const expected = createHmac("sha256", secret)
    .update(timestamp + rawBody)
    .digest("base64");
  try {
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
