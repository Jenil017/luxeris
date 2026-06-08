import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, addresses } from "@/lib/db/schema";
import { getCurrentUserId } from "@/lib/session";
import CheckoutClient, {
  type CheckoutInitial,
} from "@/components/checkout-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  // Must be signed in to reach checkout/payment.
  const userId = await getCurrentUserId();
  if (!userId) redirect("/login?next=/checkout");

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) redirect("/login?next=/checkout");

  const [addr] = await db
    .select()
    .from(addresses)
    .where(eq(addresses.userId, userId))
    .orderBy(desc(addresses.isDefault))
    .limit(1);

  const initial: CheckoutInitial = {
    fullName: addr?.name || user.name || "",
    email: user.email || "",
    phone: addr?.phone || user.phone || "",
    address: addr?.address || "",
    city: addr?.city || "",
    state: addr?.state || "",
    pincode: addr?.pincode || "",
  };

  return <CheckoutClient initial={initial} />;
}
