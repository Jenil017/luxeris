import { formatINR } from "./format";
import { SITE } from "./site";

export interface OrderEmailData {
  orderNo: string;
  email: string;
  customerName: string;
  paymentMethod: string;
  total: number;
  lines: { name: string; variantLabel: string | null; price: number; qty: number }[];
}

// Parse ORDER_EMAIL_FROM, which may be "Luxeris <orders@domain.com>" or just an email.
function parseSender(): { name: string; email: string } | null {
  const raw = process.env.ORDER_EMAIL_FROM?.trim();
  if (!raw) return null;
  const m = raw.match(/^(.*?)\s*<([^>]+)>$/);
  if (m) return { name: (m[1] || SITE.name).trim(), email: m[2].trim() };
  return { name: SITE.name, email: raw };
}

/**
 * Sends an order-confirmation email via Brevo (transactional API). No-op
 * (logs only) until BREVO_API_KEY + ORDER_EMAIL_FROM are set, so it never
 * blocks order placement.
 *
 * Get a key: Brevo → SMTP & API → API Keys. The sender email/domain must be
 * verified in Brevo (Senders, Domains & Dedicated IPs).
 */
export async function sendOrderConfirmation(o: OrderEmailData) {
  const apiKey = process.env.BREVO_API_KEY;
  const sender = parseSender();
  if (!apiKey || !sender) return;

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
    <p style="color:#5e6b60;font-size:13px">— ${SITE.name}</p>
  </div>`;

  const bcc = process.env.ORDER_EMAIL_BCC?.trim();
  const payload = {
    sender,
    to: [{ email: o.email, name: o.customerName }],
    ...(bcc ? { bcc: [{ email: bcc }] } : {}),
    subject: `Your ${SITE.name} order #${o.orderNo}`,
    htmlContent: html,
  };

  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      console.error("Brevo email failed:", res.status, await res.text());
    }
  } catch (err) {
    console.error("Order email failed:", err);
  }
}
