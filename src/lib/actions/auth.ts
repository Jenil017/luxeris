"use server";

import { cookies } from "next/headers";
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

export type AuthState = { error?: string } | null;

async function setSession(payload: SessionPayload) {
  const token = await createSession(payload);
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions);
}

function safeNext(value: FormDataEntryValue | null): string {
  const next = String(value || "");
  return next.startsWith("/") && !next.startsWith("//") ? next : "";
}

export async function adminLogin(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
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
  await setSession({ sub: "admin", role: "admin", name: "Admin" });
  redirect("/admin");
}

export async function signup(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") || "");
  const phone = String(formData.get("phone") || "").trim();
  const next = safeNext(formData.get("next"));

  if (!name) return { error: "Please enter your name." };
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "Please enter a valid email." };
  if (password.length < 6) return { error: "Password must be at least 6 characters." };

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
  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") || "");
  const next = safeNext(formData.get("next"));

  const [u] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (!u || !(await bcrypt.compare(password, u.passwordHash))) {
    return { error: "Invalid email or password." };
  }
  await setSession({ sub: String(u.id), role: "customer", name: u.name });
  redirect(next || "/account");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/");
}
