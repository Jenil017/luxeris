"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import {
  createSession,
  SESSION_COOKIE,
  sessionCookieOptions,
  type SessionPayload,
} from "@/lib/auth";
import { rateLimit, clearRateLimit, clientIp } from "@/lib/rate-limit";
import { revokeSession } from "@/lib/session";

export type AuthState = { error?: string } | null;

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
  const token = await createSession(payload);
  // "Remember me" off → drop maxAge so it becomes a session cookie that expires
  // when the browser closes.
  const options = remember
    ? sessionCookieOptions
    : { ...sessionCookieOptions, maxAge: undefined };
  (await cookies()).set(SESSION_COOKIE, token, options);
}

function safeNext(value: FormDataEntryValue | null): string {
  const next = String(value || "");
  return next.startsWith("/") && !next.startsWith("//") ? next : "";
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

export async function signup(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const { error: throttled } = await throttle("signup", 8);
  if (throttled) return { error: throttled };

  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") || "");
  const phone = String(formData.get("phone") || "").trim();
  const next = safeNext(formData.get("next"));

  if (!name) return { error: "Please enter your name." };
  if (EMAIL_RE.test(name))
    return { error: "Please enter your name, not your email address." };
  if (!EMAIL_RE.test(email)) return { error: "Please enter a valid email." };
  const pwErr = passwordError(password);
  if (pwErr) return { error: pwErr };
  if (phone && !/^[6-9]\d{9}$/.test(phone))
    return { error: "Please enter a valid 10-digit Indian mobile number." };

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existing.length) return { error: "An account with this email already exists." };

  const passwordHash = await bcrypt.hash(password, 10);
  const [u] = await db
    .insert(users)
    .values({ email, passwordHash, name, phone: phone || null })
    .returning({ id: users.id, name: users.name });

  await setSession({ sub: String(u.id), role: "customer", name: u.name });
  redirect(next || "/account");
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
