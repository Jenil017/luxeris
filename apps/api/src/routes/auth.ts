import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { db } from "@lux/core/db";
import { users, emailVerifications, passwordResets } from "@lux/core/db/schema";
import { verifyAccessToken, type SessionPayload } from "@lux/core/auth";
import { hashPassword, verifyPassword } from "@lux/core/password";
import {
  revokeAllSessions,
  revokeByRefresh,
  revokeSession,
  rotateRefresh,
  startSession,
  type TokenPair,
} from "@lux/core/session";
import { recordAudit } from "@lux/core/audit";
import { sendOtpEmail, sendPasswordResetEmail } from "@lux/core/email";
import { generateOtp, otpHash, randomToken, sha256 } from "@lux/core/tokens";
import { SITE } from "@lux/core/site";
import { bearer, clientIp, EMAIL_RE, field, PHONE_RE, throttle, type AppEnv, type Ctx } from "../lib";

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const RESET_TTL_MS = 30 * 60 * 1000;
const GENERIC_RESET_NOTICE =
  "If an account exists for that email, we've sent a password-reset link. Please check your inbox.";

/** Stronger-than-six-chars password policy. */
function passwordError(pw: string): string | null {
  if (pw.length < 8) return "Password must be at least 8 characters.";
  if (pw.length > 200) return "Password is too long.";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw))
    return "Password must include both letters and numbers.";
  return null;
}

/** Only allow a same-origin path (rejects `//evil.com`, `/\evil.com`, `javascript:`). */
function safeNext(value: string): string {
  if (!/^\/(?!\/)/.test(value)) return "";
  // eslint-disable-next-line no-control-regex -- rejecting control chars is the point
  if (/[\\\x00-\x1f]/.test(value)) return "";
  return value;
}

const devLog = (msg: string) => {
  if (process.env.ENVIRONMENT !== "production") console.log(`[dev] ${msg}`);
};

async function refreshFromBody(c: Ctx): Promise<string> {
  const body: unknown = await c.req.json().catch(() => null);
  return body && typeof body === "object" && "refreshToken" in body && typeof body.refreshToken === "string"
    ? body.refreshToken.slice(0, 200)
    : "";
}

/** Start a device session and return its first access + refresh pair. */
function signIn(c: Ctx, p: { role: SessionPayload["role"]; sub: string; name: string; userId: number | null }): Promise<TokenPair> {
  return startSession({ ...p, userAgent: c.req.header("user-agent") ?? null, ip: clientIp(c) });
}

export const auth = new Hono<AppEnv>()
  .post("/admin/login", async (c) => {
    const throttled = await throttle(c, "admin-login");
    if (throttled) return c.json({ error: throttled }, 429);

    const form = await c.req.formData();
    const email = field(form, "email").toLowerCase();
    const password = String(form.get("password") ?? "");
    const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD || "";
    if (!adminEmail || !adminPassword)
      return c.json({ error: "Admin login is not configured." }, 503);
    if (email !== adminEmail || password !== adminPassword)
      return c.json({ error: "Invalid email or password." }, 401);

    const pair = await signIn(c, { role: "admin", sub: "admin", name: "Admin", userId: null });
    c.executionCtx.waitUntil(
      recordAudit({
        actor: "admin",
        action: "login",
        entityType: "session",
        summary: "Admin signed in",
        ip: clientIp(c),
        userAgent: c.req.header("user-agent"),
      }),
    );
    return c.json({ ...pair, next: "/" });
  })

  .post("/login", async (c) => {
    const throttled = await throttle(c, "customer-login");
    if (throttled) return c.json({ error: throttled }, 429);

    const form = await c.req.formData();
    const email = field(form, "email").toLowerCase().slice(0, 160);
    const password = String(form.get("password") ?? "").slice(0, 200);
    const next = safeNext(field(form, "next"));

    const [u] = await db
      .select({ id: users.id, name: users.name, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (!u || !(await verifyPassword(password, u.passwordHash)))
      return c.json({ error: "Invalid email or password." }, 401);

    const pair = await signIn(c, { role: "customer", sub: String(u.id), name: u.name, userId: u.id });
    return c.json({ ...pair, next: next || "/account" });
  })

  // Signup is a 3-intent flow (start → otp → verify), mirroring the form steps.
  .post("/signup", async (c) => {
    const form = await c.req.formData();
    const intent = field(form, "intent") || "start";
    const email = field(form, "email").toLowerCase().slice(0, 160);
    const next = safeNext(field(form, "next"));
    const otpStep = (extra: { error?: string; notice?: string }) =>
      c.json({ step: "otp" as const, email, next, ...extra });
    const detailsStep = (error: string) => c.json({ step: "details" as const, error });

    if (intent === "resend") {
      const throttled = await throttle(c, "signup-resend");
      if (throttled) return otpStep({ error: throttled });
      const [pending] = await db
        .select({ email: emailVerifications.email })
        .from(emailVerifications)
        .where(eq(emailVerifications.email, email))
        .limit(1);
      if (!pending) return detailsStep("Your signup expired. Please start again.");
      const otp = generateOtp();
      await db
        .update(emailVerifications)
        .set({ otpHash: otpHash(email, otp), attempts: 0, expiresAt: new Date(Date.now() + OTP_TTL_MS) })
        .where(eq(emailVerifications.email, email));
      await sendOtpEmail(email, otp);
      devLog(`signup-resend OTP for ${email}: ${otp}`);
      return otpStep({ notice: "We've sent a new code." });
    }

    if (intent === "verify") {
      const throttled = await throttle(c, "signup-verify", "standard");
      if (throttled) return otpStep({ error: throttled });
      const code = field(form, "otp");
      const [pending] = await db
        .select()
        .from(emailVerifications)
        .where(eq(emailVerifications.email, email))
        .limit(1);
      if (!pending) return detailsStep("Your signup expired. Please start again.");
      if (pending.expiresAt.getTime() < Date.now()) {
        await db.delete(emailVerifications).where(eq(emailVerifications.email, email));
        return detailsStep("That code expired. Please start again.");
      }
      if (pending.attempts >= OTP_MAX_ATTEMPTS) {
        await db.delete(emailVerifications).where(eq(emailVerifications.email, email));
        return detailsStep("Too many incorrect codes. Please start again.");
      }
      if (!/^\d{6}$/.test(code) || otpHash(email, code) !== pending.otpHash) {
        await db
          .update(emailVerifications)
          .set({ attempts: pending.attempts + 1 })
          .where(eq(emailVerifications.email, email));
        const left = OTP_MAX_ATTEMPTS - (pending.attempts + 1);
        return otpStep({
          error: left > 0 ? `Incorrect code. ${left} attempt${left === 1 ? "" : "s"} left.` : "Incorrect code.",
        });
      }

      const [u] = await db
        .insert(users)
        .values({
          email,
          passwordHash: pending.passwordHash,
          name: pending.name,
          phone: pending.phone,
          emailVerified: true,
        })
        .onConflictDoNothing({ target: users.email })
        .returning({ id: users.id, name: users.name });
      await db.delete(emailVerifications).where(eq(emailVerifications.email, email));
      if (!u) return detailsStep("An account with this email already exists. Please sign in.");

      const pair = await signIn(c, { role: "customer", sub: String(u.id), name: u.name, userId: u.id });
      return c.json({ step: "done" as const, ...pair, next: next || "/account" });
    }

    // intent === "start": validate details, stash a pending (hashed) account, email the code.
    const throttled = await throttle(c, "signup-start", "standard");
    if (throttled) return detailsStep(throttled);
    const name = field(form, "name").slice(0, 120);
    const password = String(form.get("password") ?? "");
    const phone = field(form, "phone");

    if (!name) return detailsStep("Please enter your name.");
    if (EMAIL_RE.test(name)) return detailsStep("Please enter your name, not your email address.");
    if (!EMAIL_RE.test(email)) return detailsStep("Please enter a valid email.");
    const pwErr = passwordError(password);
    if (pwErr) return detailsStep(pwErr);
    if (phone && !PHONE_RE.test(phone))
      return detailsStep("Please enter a valid 10-digit Indian mobile number.");

    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing.length) return detailsStep("An account with this email already exists.");

    const otp = generateOtp();
    const values = {
      otpHash: otpHash(email, otp),
      name,
      passwordHash: await hashPassword(password),
      phone: phone || null,
      attempts: 0,
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
    };
    await db
      .insert(emailVerifications)
      .values({ email, ...values })
      .onConflictDoUpdate({ target: emailVerifications.email, set: values });

    await sendOtpEmail(email, otp);
    devLog(`signup OTP for ${email}: ${otp}`);
    return otpStep({ notice: `We've emailed a 6-digit code to ${email}.` });
  })

  // Exchange a refresh token for a new pair (rotation; replay revokes the session).
  .post("/refresh", async (c) => {
    const throttled = await throttle(c, "refresh", "standard");
    if (throttled) return c.json({ error: throttled }, 429);
    const token = await refreshFromBody(c);
    const pair = token ? await rotateRefresh(token) : null;
    if (!pair) return c.json({ error: "Your session has ended. Please sign in again." }, 401);
    return c.json(pair);
  })

  .post("/logout", async (c) => {
    // Revoke the device session server-side so neither token can be reused.
    // The access token may have expired, so the refresh token also identifies it.
    const payload = await verifyAccessToken(bearer(c));
    if (payload) await revokeSession(payload.sid);
    const token = await refreshFromBody(c);
    if (token) await revokeByRefresh(token);
    return c.json({ ok: true });
  })

  .post("/forgot-password", async (c) => {
    const throttled = await throttle(c, "password-reset-request");
    if (throttled) return c.json({ error: throttled }, 429);

    const form = await c.req.formData();
    const email = field(form, "email").toLowerCase().slice(0, 160);
    // Always return the same message to avoid leaking which emails are registered.
    if (EMAIL_RE.test(email)) {
      const [u] = await db
        .select({ id: users.id, email: users.email, name: users.name })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      if (u) {
        const token = randomToken();
        await db.delete(passwordResets).where(eq(passwordResets.userId, u.id));
        await db.insert(passwordResets).values({
          userId: u.id,
          tokenHash: sha256(token),
          expiresAt: new Date(Date.now() + RESET_TTL_MS),
        });
        const resetUrl = `${SITE.url}/reset-password?token=${token}`;
        await sendPasswordResetEmail(u.email, u.name, resetUrl);
        devLog(`password-reset link for ${email}: ${resetUrl}`);
      }
    }
    return c.json({ notice: GENERIC_RESET_NOTICE });
  })

  .post("/reset-password", async (c) => {
    const throttled = await throttle(c, "password-reset", "standard");
    if (throttled) return c.json({ error: throttled }, 429);

    const form = await c.req.formData();
    const token = field(form, "token");
    const password = String(form.get("password") ?? "");
    const pwErr = passwordError(password);
    if (pwErr) return c.json({ error: pwErr }, 400);
    if (!token) return c.json({ error: "Invalid or expired reset link." }, 400);

    const [row] = await db
      .select()
      .from(passwordResets)
      .where(eq(passwordResets.tokenHash, sha256(token)))
      .limit(1);
    if (!row || row.expiresAt.getTime() < Date.now()) {
      if (row) await db.delete(passwordResets).where(eq(passwordResets.id, row.id));
      return c.json({ error: "This reset link is invalid or has expired. Please request a new one." }, 400);
    }

    await db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, row.userId));
    await db.delete(passwordResets).where(eq(passwordResets.userId, row.userId));
    // Force a re-login everywhere after a password change.
    await revokeAllSessions(row.userId);
    return c.json({ ok: true, next: "/login?reset=1" });
  });
