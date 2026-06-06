"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { CheckIcon } from "@/components/icons";

function Confirmation() {
  const params = useSearchParams();
  const method = params.get("method");
  const isCod = method === "cod";
  const orderNo = params.get("order") ?? "";

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center sm:px-6">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-leaf text-cream">
        <CheckIcon size={32} />
      </span>
      <h1 className="mt-6 font-display text-4xl">
        {isCod ? "Order placed!" : "Payment successful!"}
      </h1>
      <p className="mt-4 text-muted">
        {isCod
          ? "Thank you for your order. You'll pay in cash when it arrives."
          : "Thank you for your order. A confirmation has been sent to your email."}
      </p>

      {orderNo ? (
        <div className="mt-8 rounded-card border border-line bg-cream-dark px-6 py-4">
          <p className="text-xs uppercase tracking-wider text-muted">
            Order number
          </p>
          <p className="mt-1 font-display text-2xl">#{orderNo}</p>
          <Link
            href={`/track-order?order=${orderNo}`}
            className="mt-2 inline-block text-sm text-primary hover:underline"
          >
            Track your order →
          </Link>
        </div>
      ) : null}

      {method === "demo" ? (
        <p className="mt-6 max-w-sm rounded-lg bg-sage/40 px-4 py-3 text-xs text-primary">
          Demo mode: no real payment was taken. Add your Cashfree keys to{" "}
          <code>.env.local</code> to enable live payments.
        </p>
      ) : null}

      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <Link
          href="/shop"
          className="rounded-full bg-primary px-7 py-3.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
        >
          Continue shopping
        </Link>
        <Link
          href="/"
          className="rounded-full border border-line px-7 py-3.5 text-sm font-medium text-ink transition-colors hover:border-primary hover:text-primary"
        >
          Back to home
        </Link>
      </div>
    </div>
  );
}

export default function OrderConfirmationPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-xl px-4 py-24 text-center text-muted">
          Loading…
        </div>
      }
    >
      <Confirmation />
    </Suspense>
  );
}
