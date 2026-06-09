"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, emailVerifications, passwordResets } from "@/lib/db/schema";
import {
  createSession,
  SESSION_COOKIE,
  sessionCookieOptions,
  SESSION_TTL,
  type SessionPayload,
} from "@/lib/auth";
import { rateLimit, clearRateLimit, clientIp } from "@/lib/rate-limit";
import {
  revokeSession,
  recordSession,
  revokeAllSessions,
} from "@/lib/session";
import { sendOtpEmail, sendPasswordResetEmail } from "@/lib/email";
import { generateOtp, randomToken, sha256 } from "@/lib/tokens";
import { SITE } from "@/lib/site";

export type AuthState = { error?: string; notice?: string } | null;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Stronger-than-six-chars password policy. */
function passwordError(pw: string): string | null {
  if (pw.length < 8) return "Password must be at least 8 characters.";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw))
    return "Password must include both letters and numbers.";
  return null;
}

/**
 * Per-IP throttle for an auth scope. Returns an error string once the caller has
 * exceeded the limit, otherwise the returned `key` should be cleared on success.
 */
async function throttle(
  scope: string,
  limit: number,
): Promise<{ error?: string; key: string }> {
  const key = `${scope}:${clientIp(await headers())}`;
  const res = rateLimit(key, { limit, windowMs: 15 * 60 * 1000 });
  if (!res.ok) {
    const mins = Math.max(1, Math.ceil(res.retryAfterSeconds / 60));
    return {
      key,
      error: `Too many attempts. Please try again in ${mins} minute${mins === 1 ? "" : "s"}.`,
    };
  }
  return { key };
}

async function setSession(payload: SessionPayload, remember = true) {
  const jti = crypto.randomUUID();
  const ttl = payload.role === "admin" ? SESSION_TTL.admin : SESSION_TTL.customer;
  const token = await createSession(payload, jti, ttl.jwt);
  // "Remember me" off → drop maxAge so it becomes a session cookie that expires
  // when the browser closes. Otherwise pin the cookie to the role's lifetime.
  const options = remember
    ? { ...sessionCookieOptions, maxAge: ttl.maxAge }
    : { ...sessionCookieOptions, maxAge: undefined };
  (await cookies()).set(SESSION_COOKIE, token, options);

  // Register customer sessions so they appear in the device-management list.
  if (payload.role === "customer") {
    const h = await headers();
    await recordSession({
      jti,
      userId: Number(payload.sub),
      userAgent: h.get("user-agent"),
      ip: clientIp(h),
      expiresAt: new Date(Date.now() + ttl.maxAge * 1000),
    });
  }
}

function safeNext(value: FormDataEntryValue | null): string {
  const next = String(value || "");
  // Only allow a same-origin path: exactly one leading slash, and no
  // backslashes or control characters. This rejects open-redirect vectors like
  // `//evil.com`, `/\evil.com` (browsers treat `\` as `/`), and `javascript:…`.
  if (!/^\/(?!\/)/.test(next)) return "";
  if (/[\\\x00-\x1f]/.test(next)) return "";
  return next;
}

export async function adminLogin(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const { error: throttled, key } = await throttle("admin-login", 5);
  if (throttled) return { error: throttled };

  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") || "");
  const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "";

  if (!adminEmail || !adminPassword) {
    return { error: "Admin login is not configured (set ADMIN_EMAIL / ADMIN_PASSWORD)." };
  }
  if (email !== adminEmail || password !== adminPassword) {
    return { error: "Invalid email or password." };
  }
  clearRateLimit(key); // successful login resets the throttle
  await setSession({ sub: "admin", role: "admin", name: "Admin" });
  redirect("/admin");
}

/* ----------------------- Signup with email OTP ----------------------- */

export type SignupState =
  | { step: "details"; error?: string }
  | {
      step: "otp";
      email: string;
      next: string;
      error?: string;
      notice?: string;
    }
  | null;

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function devLogOtp(label: string, email: string, otp: string) {
  if (process.env.NODE_ENV !== "production") {
    console.log(`[dev] ${label} OTP for ${email}: ${otp}`);
  }
}

// Step 1: validate details, stash a pending (hashed) account, email the code.
async function startSignup(formData: FormData): Promise<SignupState> {
  const { error: throttled } = await throttle("signup-start", 6);
  if (throttled) return { step: "details", error: throttled };

  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") || "");
  const phone = String(formData.get("phone") || "").trim();
  const next = safeNext(formData.get("next"));

  if (!name) return { step: "details", error: "Please enter your name." };
  if (EMAIL_RE.test(name))
    return {
      step: "details",
      error: "Please enter your name, not your email address.",
    };
  if (!EMAIL_RE.test(email))
    return { step: "details", error: "Please enter a valid email." };
  const pwErr = passwordError(password);
  if (pwErr) return { step: "details", error: pwErr };
  if (phone && !/^[6-9]\d{9}$/.test(phone))
    return {
      step: "details",
      error: "Please enter a valid 10-digit Indian mobile number.",
    };

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existing.length)
    return {
      step: "details",
      error: "An account with this email already exists.",
    };

  const otp = generateOtp();
  const otpHash = await bcrypt.hash(otp, 10);
  const passwordHash = await bcrypt.hash(password, 10);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  await db
    .insert(emailVerifications)
    .values({
      email,
      otpHash,
      name,
      passwordHash,
      phone: phone || null,
      attempts: 0,
      expiresAt,
    })
    .onConflictDoUpdate({
      target: emailVerifications.email,
      set: { otpHash, name, passwordHash, phone: phone || null, attempts: 0, expiresAt },
    });

  await sendOtpEmail(email, otp);
  devLogOtp("signup", email, otp);

  return {
    step: "otp",
    email,
    next,
    notice: `We've emailed a 6-digit code to ${email}.`,
  };
}

// Resend a fresh code for an in-progress signup.
async function resendSignupOtp(formData: FormData): Promise<SignupState> {
  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  const next = safeNext(formData.get("next"));

  const { error: throttled } = await throttle("signup-resend", 4);
  if (throttled) return { step: "otp", email, next, error: throttled };

  const [pending] = await db
    .select({ email: emailVerifications.email })
    .from(emailVerifications)
    .where(eq(emailVerifications.email, email))
    .limit(1);
  if (!pending)
    return { step: "details", error: "Your signup expired. Please start again." };

  const otp = generateOtp();
  const otpHash = await bcrypt.hash(otp, 10);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);
  await db
    .update(emailVerifications)
    .set({ otpHash, attempts: 0, expiresAt })
    .where(eq(emailVerifications.email, email));

  await sendOtpEmail(email, otp);
  devLogOtp("signup-resend", email, otp);

  return { step: "otp", email, next, notice: "We've sent a new code." };
}

// Step 2: verify the code and create the real account.
async function verifySignupOtp(formData: FormData): Promise<SignupState> {
  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  const next = safeNext(formData.get("next"));
  const code = String(formData.get("otp") || "").trim();

  const { error: throttled } = await throttle("signup-verify", 10);
  if (throttled) return { step: "otp", email, next, error: throttled };

  const [pending] = await db
    .select()
    .from(emailVerifications)
    .where(eq(emailVerifications.email, email))
    .limit(1);
  if (!pending)
    return { step: "details", error: "Your signup expired. Please start again." };

  if (new Date(pending.expiresAt).getTime() < Date.now()) {
    await db.delete(emailVerifications).where(eq(emailVerifications.email, email));
    return { step: "details", error: "That code expired. Please start again." };
  }
  if (pending.attempts >= OTP_MAX_ATTEMPTS) {
    await db.delete(emailVerifications).where(eq(emailVerifications.email, email));
    return {
      step: "details",
      error: "Too many incorrect codes. Please start again.",
    };
  }
  if (!/^\d{6}$/.test(code) || !(await bcrypt.compare(code, pending.otpHash))) {
    await db
      .update(emailVerifications)
      .set({ attempts: pending.attempts + 1 })
      .where(eq(emailVerifications.email, email));
    const left = OTP_MAX_ATTEMPTS - (pending.attempts + 1);
    return {
      step: "otp",
      email,
      next,
      error:
        left > 0
          ? `Incorrect code. ${left} attempt${left === 1 ? "" : "s"} left.`
          : "Incorrect code.",
    };
  }

  // Verified — create the account.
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

  if (!u)
    return {
      step: "details",
      error: "An account with this email already exists. Please sign in.",
    };

  await setSession({ sub: String(u.id), role: "customer", name: u.name });
  redirect(next || "/account");
}

export async function signupAction(
  _prev: SignupState,
  formData: FormData,
): Promise<SignupState> {
  const intent = String(formData.get("intent") || "start");
  if (intent === "verify") return verifySignupOtp(formData);
  if (intent === "resend") return resendSignupOtp(formData);
  return startSignup(formData);
}

export async function customerLogin(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const { error: throttled, key } = await throttle("customer-login", 5);
  if (throttled) return { error: throttled };

  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") || "");
  const remember = formData.get("remember") === "on";
  const next = safeNext(formData.get("next"));

  const [u] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (!u || !(await bcrypt.compare(password, u.passwordHash))) {
    return { error: "Invalid email or password." };
  }
  clearRateLimit(key); // successful login resets the throttle
  await setSession({ sub: String(u.id), role: "customer", name: u.name }, remember);
  redirect(next || "/account");
}

export async function logout() {
  const store = await cookies();
  // Revoke the token server-side so a captured copy can't be replayed after logout.
  await revokeSession(store.get(SESSION_COOKIE)?.value);
  store.delete(SESSION_COOKIE);
  redirect("/");
}

/* --------------------- Forgot / reset password --------------------- */

const RESET_TTL_MS = 30 * 60 * 1000;
const GENERIC_RESET_NOTICE =
  "If an account exists for that email, we've sent a password-reset link. Please check your inbox.";

export async function requestPasswordReset(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const { error: throttled } = await throttle("password-reset-request", 5);
  if (throttled) return { error: throttled };

  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();

  // Always return the same message to avoid leaking which emails are registered.
  if (EMAIL_RE.test(email)) {
    const [u] = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (u) {
      const token = randomToken();
      const tokenHash = sha256(token);
      const expiresAt = new Date(Date.now() + RESET_TTL_MS);
      await db.delete(passwordResets).where(eq(passwordResets.userId, u.id));
      await db.insert(passwordResets).values({ userId: u.id, tokenHash, expiresAt });

      const resetUrl = `${SITE.url}/reset-password?token=${token}`;
      await sendPasswordResetEmail(u.email, u.name, resetUrl);
      if (process.env.NODE_ENV !== "production")
        console.log(`[dev] password-reset link for ${email}: ${resetUrl}`);
    }
  }

  return { notice: GENERIC_RESET_NOTICE };
}

export async function resetPassword(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const { error: throttled } = await throttle("password-reset", 8);
  if (throttled) return { error: throttled };

  const token = String(formData.get("token") || "").trim();
  const password = String(formData.get("password") || "");

  const pwErr = passwordError(password);
  if (pwErr) return { error: pwErr };
  if (!token) return { error: "Invalid or expired reset link." };

  const tokenHash = sha256(token);
  const [row] = await db
    .select()
    .from(passwordResets)
    .where(eq(passwordResets.tokenHash, tokenHash))
    .limit(1);

  if (!row || new Date(row.expiresAt).getTime() < Date.now()) {
    if (row) await db.delete(passwordResets).where(eq(passwordResets.id, row.id));
    return {
      error: "This reset link is invalid or has expired. Please request a new one.",
    };
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await db.update(users).set({ passwordHash }).where(eq(users.id, row.userId));
  await db.delete(passwordResets).where(eq(passwordResets.userId, row.userId));
  // Force a re-login everywhere after a password change.
  await revokeAllSessions(row.userId);

  redirect("/login?reset=1");
}
