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
          <td style="padding:8px 0;border-bottom:1px solid #eef2e8">${l.qty}× ${l.name}${
            l.variantLabel ? ` <span style="color:#5e6b60">(${l.variantLabel})</span>` : ""
          }</td>
          <td align="right" style="padding:8px 0;border-bottom:1px solid #eef2e8;white-space:nowrap">${formatINR(
            l.price * l.qty,
          )}</td>
        </tr>`,
    )
    .join("");

  const totalsRow = (label: string, value: string, opts?: { strong?: boolean; color?: string }) =>
    `<tr>
      <td style="padding:3px 0;${opts?.strong ? "font-weight:bold;" : ""}color:${opts?.color ?? "#5e6b60"}">${label}</td>
      <td align="right" style="padding:3px 0;${opts?.strong ? "font-weight:bold;" : ""}color:${opts?.color ?? "#1f2a23"}">${value}</td>
    </tr>`;

  const trackUrl = `${SITE.url}/track-order?order=${o.orderNo}&email=${encodeURIComponent(o.email)}`;

  return `
  <div style="background:#f4f7f0;padding:24px 0;font-family:Arial,Helvetica,sans-serif">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td align="center">
        <table role="presentation" width="540" cellpadding="0" cellspacing="0" style="max-width:540px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e1e7da">
          <tr><td style="background:#3b6b47;padding:18px 28px">
            <span style="color:#fbfcf8;font-size:22px;font-family:Georgia,serif;letter-spacing:.5px">Luxeris</span>
          </td></tr>
          <tr><td style="padding:28px">
            <h2 style="margin:0 0 6px;color:#1f2a23;font-family:Georgia,serif">Thank you, ${o.customerName}!</h2>
            <p style="margin:0 0 4px;color:#5e6b60">Your order <strong style="color:#1f2a23">#${o.orderNo}</strong> is confirmed${
              o.paymentMethod === "cod" ? " — Cash on Delivery" : ""
            }.</p>

            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;font-size:14px;color:#1f2a23">${itemRows}</table>

            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">
              ${totalsRow("Subtotal", formatINR(o.subtotal))}
              ${o.discount > 0 ? totalsRow(`Discount${o.couponCode ? ` (${o.couponCode})` : ""}`, "−" + formatINR(o.discount), { color: "#4f7d57" }) : ""}
              ${totalsRow("Shipping", o.shipping === 0 ? "Free" : formatINR(o.shipping))}
              ${totalsRow("Total", formatINR(o.total), { strong: true })}
            </table>

            <table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 8px">
              <tr><td style="border-radius:999px;background:#3b6b47">
                <a href="${trackUrl}" style="display:inline-block;padding:12px 28px;color:#fbfcf8;text-decoration:none;font-size:14px;font-weight:bold">Track your order →</a>
              </td></tr>
            </table>

            <p style="margin:16px 0 0;color:#5e6b60;font-size:13px">We'll email you tracking details once your order ships.</p>
          </td></tr>
          <tr><td style="background:#eef2e8;padding:16px 28px;color:#5e6b60;font-size:12px">
            Luxeris · Made in India · Prices in INR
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
function buildSimpleEmail(heading: string, bodyHtml: string): string {
  return `
  <div style="background:#f4f7f0;padding:24px 0;font-family:Arial,Helvetica,sans-serif">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
      <table role="presentation" width="540" cellpadding="0" cellspacing="0" style="max-width:540px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e1e7da">
        <tr><td style="background:#3b6b47;padding:18px 28px">
          <span style="color:#fbfcf8;font-size:22px;font-family:Georgia,serif;letter-spacing:.5px">${SITE.name}</span>
        </td></tr>
        <tr><td style="padding:28px;color:#1f2a23">
          <h2 style="margin:0 0 12px;font-family:Georgia,serif">${heading}</h2>
          ${bodyHtml}
        </td></tr>
        <tr><td style="background:#eef2e8;padding:16px 28px;color:#5e6b60;font-size:12px">
          ${SITE.name} · If you didn't request this, you can safely ignore this email.
        </td></tr>
      </table>
    </td></tr></table>
  </div>`;
}

/** Email a 6-digit signup verification code. */
export async function sendOtpEmail(email: string, otp: string): Promise<boolean> {
  const body = `
    <p style="margin:0 0 16px;color:#5e6b60">Use this code to verify your email and finish creating your ${SITE.name} account. It expires in 10 minutes.</p>
    <div style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#1f2a23;background:#eef2e8;border-radius:10px;padding:16px;text-align:center">${otp}</div>
    <p style="margin:16px 0 0;color:#5e6b60;font-size:13px">If you didn't try to sign up, you can ignore this email.</p>`;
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
    <p style="margin:0 0 16px;color:#5e6b60">Hi ${name || "there"}, we received a request to reset your ${SITE.name} password. This link expires in 30 minutes.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 16px"><tr><td style="border-radius:999px;background:#3b6b47">
      <a href="${resetUrl}" style="display:inline-block;padding:12px 28px;color:#fbfcf8;text-decoration:none;font-size:14px;font-weight:bold">Reset password →</a>
    </td></tr></table>
    <p style="margin:0;color:#5e6b60;font-size:13px;word-break:break-all">Or paste this link into your browser:<br>${resetUrl}</p>`;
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
