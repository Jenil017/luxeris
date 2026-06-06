import { Resend } from "resend";
import { formatINR } from "./format";

export interface OrderEmailData {
  orderNo: string;
  email: string;
  customerName: string;
  paymentMethod: string;
  total: number;
  lines: { name: string; variantLabel: string | null; price: number; qty: number }[];
}

/**
 * Sends an order-confirmation email via Resend. No-op (logs only) until
 * RESEND_API_KEY is configured, so it never blocks order placement.
 */
export async function sendOrderConfirmation(o: OrderEmailData) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return;

  const from =
    process.env.ORDER_EMAIL_FROM || "Luxeris <onboarding@resend.dev>";
  const resend = new Resend(key);

  const rows = o.lines
    .map(
      (l) =>
        `<tr><td style="padding:4px 0">${l.qty}× ${l.name}${
          l.variantLabel ? ` (${l.variantLabel})` : ""
        }</td><td align="right">${formatINR(l.price * l.qty)}</td></tr>`,
    )
    .join("");

  const html = `
  <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1f2a23">
    <h2 style="color:#3b6b47">Thank you for your order, ${o.customerName}!</h2>
    <p>Your order <strong>#${o.orderNo}</strong> is confirmed${
      o.paymentMethod === "cod" ? " (Cash on Delivery)" : ""
    }.</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0">${rows}
      <tr><td style="padding-top:8px;border-top:1px solid #e1e7da"><strong>Total</strong></td>
      <td align="right" style="padding-top:8px;border-top:1px solid #e1e7da"><strong>${formatINR(
        o.total,
      )}</strong></td></tr>
    </table>
    <p style="color:#5e6b60;font-size:13px">We'll email you tracking details once your order ships.</p>
    <p style="color:#5e6b60;font-size:13px">— Luxeris</p>
  </div>`;

  try {
    await resend.emails.send({
      from,
      to: o.email,
      bcc: process.env.ORDER_EMAIL_BCC || undefined,
      subject: `Your Luxeris order #${o.orderNo}`,
      html,
    });
  } catch (err) {
    console.error("Order email failed:", err);
  }
}
