import { Link } from "react-router";
import type { Route } from "./+types/offline";
import { pageMeta } from "~/lib/meta";
import { Logo } from "~/components/logo";

export const meta: Route.MetaFunction = () => pageMeta({ title: "Offline" });

export default function OfflinePage() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
      <Logo className="h-12 w-auto text-ink" />
      <span className="sr-only">Luxeris</span>
      <h1 className="mt-6 font-display text-3xl">You&apos;re offline</h1>
      <p className="mt-3 text-muted">
        It looks like you&apos;ve lost your connection. Check your network and try
        again — anything in your cart is saved on this device.
      </p>
      <Link
        to="/"
        className="mt-8 rounded-full bg-primary px-6 py-3 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
      >
        Try again
      </Link>
    </div>
  );
}
