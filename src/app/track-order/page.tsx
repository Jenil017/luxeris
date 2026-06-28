import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUserId } from "@/lib/session";
import TrackOrderForm from "./track-order-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Track your order" };

export default async function TrackOrderPage() {
  // Signed-in customers track straight from their order history — no email or
  // order number to type. This public form stays for logged-out / guest lookups.
  const userId = await getCurrentUserId();
  if (userId) redirect("/account");

  return (
    <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
      <p className="eyebrow text-primary">Orders</p>
      <h1 className="mt-3 font-display text-4xl sm:text-5xl">Track your order</h1>
      <p className="mt-3 text-muted">
        Enter your order number and email to see its progress.
      </p>

      <TrackOrderForm />
    </div>
  );
}
