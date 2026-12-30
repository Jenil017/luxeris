import { formatINR } from "./format";
import { SITE } from "./site";

export interface OrderEmailData {
  orderNo: string;
  email: string;
  customerName: string;
  paymentMethod: string;
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  couponCode?: string | null;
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

function buildHtml(o: OrderEmailData): string {
  const itemRows = o.lines
    .map(
      (l) =>
        `<tr>
          <td style="padding:8px 0;border-bottom:1px solid #f8eeee">${l.qty}× ${l.name}${
            l.variantLabel ? ` <span style="color:#685252">(${l.variantLabel})</span>` : ""
          }</td>
          <td align="right" style="padding:8px 0;border-bottom:1px solid #f8eeee;white-space:nowrap">${formatINR(
            l.price * l.qty,
          )}</td>
        </tr>`,
    )
    .join("");

  const totalsRow = (label: string, value: string, opts?: { strong?: boolean; color?: string }) =>
    `<tr>
      <td style="padding:3px 0;${opts?.strong ? "font-weight:bold;" : ""}color:${opts?.color ?? "#685252"}">${label}</td>
      <td align="right" style="padding:3px 0;${opts?.strong ? "font-weight:bold;" : ""}color:${opts?.color ?? "#291718"}">${value}</td>
    </tr>`;

  const trackUrl = `${SITE.url}/account/orders/${o.orderNo}`;

  return `
  <div style="background:#fdfafa;padding:24px 0;font-family:Arial,Helvetica,sans-serif">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td align="center">
        <table role="presentation" width="540" cellpadding="0" cellspacing="0" style="max-width:540px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e6dbdb">
          <tr><td style="background:#b7162d;padding:18px 28px">
            <img src="${SITE.url}/brand/logo-email.png" width="139" height="32" alt="${SITE.name}" style="display:block;border:0;height:32px;width:139px">
          </td></tr>
          <tr><td style="padding:28px">
            <h2 style="margin:0 0 6px;color:#291718">Thank you, ${o.customerName}!</h2>
            <p style="margin:0 0 4px;color:#685252">Your order <strong style="color:#291718">#${o.orderNo}</strong> is confirmed${
              o.paymentMethod === "cod" ? " — Cash on Delivery" : ""
            }.</p>

            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;font-size:14px;color:#291718">${itemRows}</table>

            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">
              ${totalsRow("Subtotal", formatINR(o.subtotal))}
              ${o.discount > 0 ? totalsRow(`Discount${o.couponCode ? ` (${o.couponCode})` : ""}`, "−" + formatINR(o.discount), { color: "#296e38" }) : ""}
              ${totalsRow("Shipping", o.shipping === 0 ? "Free" : formatINR(o.shipping))}
              ${totalsRow("Total", formatINR(o.total), { strong: true })}
            </table>

            <table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 8px">
              <tr><td style="border-radius:999px;background:#b7162d">
                <a href="${trackUrl}" style="display:inline-block;padding:12px 28px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold">Track your order →</a>
              </td></tr>
            </table>

            <p style="margin:16px 0 0;color:#685252;font-size:13px">We'll email you tracking details once your order ships.</p>
          </td></tr>
          <tr><td style="background:#f8eeee;padding:16px 28px;color:#685252;font-size:12px">
            Luxeris · Shipped across India · Prices in INR
          </td></tr>
        </table>
      </td></tr>
    </table>
  </div>`;
}

// Generic Brevo transactional send. Returns false (and logs) when email isn't
// configured or the request fails, so callers can fall back gracefully.
async function sendBrevoEmail(opts: {
  to: string;
  toName?: string;
  subject: string;
  html: string;
}): Promise<boolean> {
  const apiKey = process.env.BREVO_API_KEY;
  const sender = parseSender();
  if (!apiKey || !sender) return false;

  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender,
        to: [{ email: opts.to, ...(opts.toName ? { name: opts.toName } : {}) }],
        subject: opts.subject,
        htmlContent: opts.html,
      }),
    });
    if (!res.ok) {
      console.error("Brevo email failed:", res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error("Email send failed:", err);
    return false;
  }
}

// Branded wrapper for short transactional emails (OTP, password reset).
function buildSimpleEmail(
  heading: string,
  bodyHtml: string,
  footer = "If you didn't request this, you can safely ignore this email.",
): string {
  return `
  <div style="background:#fdfafa;padding:24px 0;font-family:Arial,Helvetica,sans-serif">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
      <table role="presentation" width="540" cellpadding="0" cellspacing="0" style="max-width:540px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e6dbdb">
        <tr><td style="background:#b7162d;padding:18px 28px">
          <img src="${SITE.url}/brand/logo-email.png" width="139" height="32" alt="${SITE.name}" style="display:block;border:0;height:32px;width:139px">
        </td></tr>
        <tr><td style="padding:28px;color:#291718">
          <h2 style="margin:0 0 12px">${heading}</h2>
          ${bodyHtml}
        </td></tr>
        <tr><td style="background:#f8eeee;padding:16px 28px;color:#685252;font-size:12px">
          ${SITE.name} · ${footer}
        </td></tr>
      </table>
    </td></tr></table>
  </div>`;
}

/** Email a 6-digit signup verification code. */
export async function sendOtpEmail(email: string, otp: string): Promise<boolean> {
  const body = `
    <p style="margin:0 0 16px;color:#685252">Use this code to verify your email and finish creating your ${SITE.name} account. It expires in 10 minutes.</p>
    <div style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#291718;background:#f8eeee;border-radius:10px;padding:16px;text-align:center">${otp}</div>
    <p style="margin:16px 0 0;color:#685252;font-size:13px">If you didn't try to sign up, you can ignore this email.</p>`;
  return sendBrevoEmail({
    to: email,
    subject: `${otp} is your ${SITE.name} verification code`,
    html: buildSimpleEmail("Verify your email", body),
  });
}

/** Email a password-reset link. */
export async function sendPasswordResetEmail(
  email: string,
  name: string,
  resetUrl: string,
): Promise<boolean> {
  const body = `
    <p style="margin:0 0 16px;color:#685252">Hi ${name || "there"}, we received a request to reset your ${SITE.name} password. This link expires in 30 minutes.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 16px"><tr><td style="border-radius:999px;background:#b7162d">
      <a href="${resetUrl}" style="display:inline-block;padding:12px 28px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold">Reset password →</a>
    </td></tr></table>
    <p style="margin:0;color:#685252;font-size:13px;word-break:break-all">Or paste this link into your browser:<br>${resetUrl}</p>`;
  return sendBrevoEmail({
    to: email,
    toName: name,
    subject: `Reset your ${SITE.name} password`,
    html: buildSimpleEmail("Reset your password", body),
  });
}

/**
 * Sends an order-confirmation email via Brevo (transactional API). No-op
 * (logs only) until BREVO_API_KEY + ORDER_EMAIL_FROM are set, so it never
 * blocks order placement.
 */
export async function sendOrderConfirmation(o: OrderEmailData) {
  const apiKey = process.env.BREVO_API_KEY;
  const sender = parseSender();
  if (!apiKey || !sender) return;

  const bcc = process.env.ORDER_EMAIL_BCC?.trim();
  const payload = {
    sender,
    to: [{ email: o.email, name: o.customerName }],
    ...(bcc ? { bcc: [{ email: bcc }] } : {}),
    subject: `Your ${SITE.name} order #${o.orderNo}`,
    htmlContent: buildHtml(o),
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

const STATUS_EMAIL: Record<string, { subject: string; heading: string; line: string }> = {
  shipped: {
    subject: "is on its way",
    heading: "Your order has shipped",
    line: "It usually reaches you in 3–7 business days.",
  },
  out_for_delivery: {
    subject: "is out for delivery",
    heading: "Arriving today",
    line: "Your order is out for delivery. Keep your phone nearby for the courier's call.",
  },
  delivered: {
    subject: "has been delivered",
    heading: "Delivered",
    line: "Your order has been delivered. If anything arrived damaged, message us on WhatsApp within 48 hours.",
  },
};

const escapeHtml = (v: string) =>
  v.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

/** Email the customer when an order is shipped, out for delivery or delivered. No-op for other statuses. */
export async function sendOrderStatusEmail(o: {
  orderNo: string;
  email: string;
  customerName: string;
  status: string;
  courier: string | null;
  trackingNumber: string | null;
}): Promise<boolean> {
  const copy = STATUS_EMAIL[o.status];
  if (!copy) return false;
  const trackingParts = [
    o.courier && escapeHtml(o.courier),
    o.trackingNumber && `tracking number <strong>${escapeHtml(o.trackingNumber)}</strong>`,
  ].filter(Boolean);
  const tracking =
    o.status === "shipped" && trackingParts.length
      ? `<p style="margin:0 0 12px;color:#291718">${trackingParts.join(", ")}</p>`
      : "";
  const body = `
    <p style="margin:0 0 12px;color:#685252">Hi ${escapeHtml(o.customerName)}, ${copy.line}</p>
    ${tracking}
    <p style="margin:20px 0 0"><a href="${SITE.url}/account/orders/${o.orderNo}" style="display:inline-block;padding:12px 28px;border-radius:999px;background:#b7162d;color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold">Track order #${o.orderNo}</a></p>`;
  return sendBrevoEmail({
    to: o.email,
    toName: o.customerName,
    subject: `Your ${SITE.name} order #${o.orderNo} ${copy.subject}`,
    html: buildSimpleEmail(copy.heading, body, "Questions? Message us on WhatsApp and a person will help."),
  });
}

/** Tell the admin which products just crossed a stock alert level. Sent to ADMIN_EMAIL. */
export async function sendLowStockEmail(items: { name: string; stock: number; level: "low" | "critical" }[]): Promise<boolean> {
  const to = process.env.ADMIN_EMAIL;
  if (!to || !items.length) return false;
  const critical = items.some((i) => i.level === "critical");
  const rows = items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0;border-bottom:1px solid #f8eeee">${i.name}</td>` +
        `<td align="right" style="padding:6px 0;border-bottom:1px solid #f8eeee;color:${i.level === "critical" ? "#b7162d" : "#685252"};font-weight:bold">${i.stock} left</td></tr>`,
    )
    .join("");
  return sendBrevoEmail({
    to,
    subject: `${critical ? "Reorder now" : "Stock running low"}: ${items.map((i) => i.name).join(", ")}`.slice(0, 150),
    html: buildSimpleEmail(
      critical ? "Time to reorder" : "Stock is running low",
      `<p style="margin:0 0 12px;color:#685252">These products just dropped to their alert level. Orders still go through; restock and record it in Admin → Products.</p>
       <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;color:#291718">${rows}</table>`,
      "Stock alert levels are set in Admin → Settings.",
    ),
  });
}
