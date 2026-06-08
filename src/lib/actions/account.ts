"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { addresses } from "@/lib/db/schema";
import {
  getCurrentUserId,
  getSession,
  revokeSessionJti,
  revokeOtherSessions,
} from "@/lib/session";

export async function addAddress(formData: FormData) {
  const userId = await getCurrentUserId();
  if (!userId) throw new Error("Unauthorized");

  const data = {
    name: String(formData.get("name") || "").trim(),
    phone: String(formData.get("phone") || "").trim(),
    address: String(formData.get("address") || "").trim(),
    city: String(formData.get("city") || "").trim(),
    state: String(formData.get("state") || "").trim(),
    pincode: String(formData.get("pincode") || "").trim(),
  };
  if (!data.name || !data.address || !data.city || !data.state || !data.pincode) {
    return;
  }
  if (!/^[6-9]\d{9}$/.test(data.phone)) return;
  if (!/^\d{6}$/.test(data.pincode)) return;

  const existing = await db
    .select({ id: addresses.id })
    .from(addresses)
    .where(eq(addresses.userId, userId));
  const makeDefault = formData.get("isDefault") === "on" || existing.length === 0;

  if (makeDefault) {
    await db
      .update(addresses)
      .set({ isDefault: false })
      .where(eq(addresses.userId, userId));
  }
  await db.insert(addresses).values({ userId, ...data, isDefault: makeDefault });
  revalidatePath("/account");
}

export async function deleteAddress(formData: FormData) {
  const userId = await getCurrentUserId();
  if (!userId) throw new Error("Unauthorized");
  const id = Number(formData.get("id"));
  await db
    .delete(addresses)
    .where(and(eq(addresses.id, id), eq(addresses.userId, userId)));
  revalidatePath("/account");
}

export async function setDefaultAddress(formData: FormData) {
  const userId = await getCurrentUserId();
  if (!userId) throw new Error("Unauthorized");
  const id = Number(formData.get("id"));
  await db
    .update(addresses)
    .set({ isDefault: false })
    .where(eq(addresses.userId, userId));
  await db
    .update(addresses)
    .set({ isDefault: true })
    .where(and(eq(addresses.id, id), eq(addresses.userId, userId)));
  revalidatePath("/account");
}

/* -------------------------- Device sessions -------------------------- */

export async function revokeDeviceSession(formData: FormData) {
  const session = await getSession();
  if (!session || session.role !== "customer") throw new Error("Unauthorized");
  const jti = String(formData.get("jti") || "");
  if (jti) await revokeSessionJti(Number(session.sub), jti);
  revalidatePath("/account");
}

export async function signOutOtherDevices() {
  const session = await getSession();
  if (!session || session.role !== "customer") throw new Error("Unauthorized");
  await revokeOtherSessions(Number(session.sub), String(session.jti || ""));
  revalidatePath("/account");
}
