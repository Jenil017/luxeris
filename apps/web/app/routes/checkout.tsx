import type { Route } from "./+types/checkout";
import { useEffect, useState } from "react";
import RequireRole from "@lux/ui/require-role";
import CheckoutClient, { type CheckoutInitial, type PaymentOptions, type SavedAddress } from "~/components/checkout-client";
import { api } from "@lux/ui/api";
import { pageMeta } from "~/lib/meta";

export const meta: Route.MetaFunction = () =>
  pageMeta({ title: "Checkout", noindex: true });

// Fetch the prefill before mounting CheckoutClient so useState is seeded correctly.
function CheckoutContent() {
  const [initial, setInitial] = useState<CheckoutInitial | undefined>();
  const [saved, setSaved] = useState<SavedAddress[]>([]);
  // Unknown (request failed): offer both; the API still refuses what isn't allowed.
  const [payments, setPayments] = useState<PaymentOptions>({ online: true, cod: true });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    api<CheckoutInitial & { payments: PaymentOptions; addresses?: SavedAddress[] }>("/account/checkout")
      .then(({ payments, addresses = [], ...prefill }) => {
        setInitial(prefill);
        setSaved(addresses);
        setPayments(payments);
      })
      .catch(() => {/* prefill optional — form still works empty */})
      .finally(() => setReady(true));
  }, []);

  if (!ready) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="h-10 w-48 animate-pulse rounded bg-cream-dark" />
        <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_380px]">
          <div className="space-y-4">
            <div className="h-8 w-40 animate-pulse rounded bg-cream-dark" />
            <div className="h-12 animate-pulse rounded-lg bg-cream-dark" />
            <div className="h-12 animate-pulse rounded-lg bg-cream-dark" />
            <div className="h-12 animate-pulse rounded-lg bg-cream-dark" />
          </div>
        </div>
      </div>
    );
  }

  return <CheckoutClient initial={initial} saved={saved} payments={payments} />;
}

export default function CheckoutRoute() {
  return (
    <RequireRole role="customer">
      <CheckoutContent />
    </RequireRole>
  );
}
