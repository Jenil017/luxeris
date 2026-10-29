import type { Route } from "./+types/account";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { api, ApiError } from "~/lib/api";
import { clearToken } from "~/lib/session";
import RequireRole from "~/components/require-role";
import { formatINR } from "@lux/core/format";
import { orderNumber, STATUS_LABEL } from "@lux/core/orders";
import { pageMeta } from "~/lib/meta";

export const meta: Route.MetaFunction = () =>
  pageMeta({ title: "My account", noindex: true });

/* ------------------------------------------------------------------ Types */

interface AccountUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
}

interface Address {
  id: number;
  name: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
}

interface OrderItem {
  id: number;
  name: string;
  variantLabel: string | null;
  qty: number;
  price: number;
  orderId: number;
}

interface Order {
  id: number;
  status: string;
  total: number;
  createdAt: string;
  items: OrderItem[];
}

interface DeviceSession {
  jti: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  current: boolean;
}

interface AccountData {
  user: AccountUser;
  addresses: Address[];
  orders: Order[];
  sessions: DeviceSession[];
}

/* --------------------------------------------------------------- Helpers */

function deviceLabel(ua: string | null): string {
  if (!ua) return "Unknown device";
  const browser = /Edg/.test(ua)
    ? "Edge"
    : /OPR|Opera/.test(ua)
      ? "Opera"
      : /Chrome/.test(ua)
        ? "Chrome"
        : /Firefox/.test(ua)
          ? "Firefox"
          : /Safari/.test(ua)
            ? "Safari"
            : "Browser";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Macintosh|Mac OS X/.test(ua)
      ? "macOS"
      : /Android/.test(ua)
        ? "Android"
        : /iPhone|iPad|iOS/.test(ua)
          ? "iOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "";
  return os ? `${browser} · ${os}` : browser;
}

/* --------------------------------------------------------- Account page */

const field =
  "mt-1 w-full rounded-lg border border-line bg-cream px-3 py-2 text-sm outline-none focus:border-primary";

function AccountContent() {
  const navigate = useNavigate();
  const [data, setData] = useState<AccountData | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [mutating, setMutating] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [addFormKey, setAddFormKey] = useState(0);

  async function refetch() {
    const result = await api<AccountData>("/account");
    setData(result);
  }

  useEffect(() => {
    api<AccountData>("/account")
      .then(setData)
      .catch(() => setLoadError(true));
  }, []);

  async function mutate(id: string, fn: () => Promise<unknown>) {
    setMutating(id);
    setMutationError(null);
    try {
      await fn();
      await refetch();
    } catch (err) {
      setMutationError(
        err instanceof ApiError ? err.message : "Something went wrong. Please try again.",
      );
    } finally {
      setMutating(null);
    }
  }

  async function handleLogout() {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      // best-effort; always clear client token
    }
    clearToken();
    navigate("/");
  }

  async function handleAddAddress(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await mutate("add-address", () =>
      api("/account/addresses", { method: "POST", body: fd }),
    );
    if (detailsRef.current) detailsRef.current.open = false;
    setAddFormKey((k) => k + 1);
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <p className="text-muted">Could not load your account. Please refresh.</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="h-10 w-56 animate-pulse rounded bg-cream-dark" />
        <div className="mt-10 space-y-8">
          <div className="h-24 animate-pulse rounded-card bg-cream-dark" />
          <div className="h-32 animate-pulse rounded-card bg-cream-dark" />
        </div>
      </div>
    );
  }

  const { user, addresses, orders, sessions } = data;
  const hasOtherSessions = sessions.some((s) => !s.current);

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl">Hello, {user.name}</h1>
          <p className="mt-1 text-muted">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="rounded-full border border-line px-5 py-2 text-sm transition-colors hover:border-primary hover:text-primary"
        >
          Sign out
        </button>
      </div>

      {mutationError ? (
        <p className="mt-4 rounded-lg bg-berry/10 px-3 py-2 text-sm text-berry">
          {mutationError}
        </p>
      ) : null}

      {/* Latest order — quick-glance status + jump straight to tracking */}
      {orders.length > 0 ? (
        <Link
          to={`/account/orders/${orderNumber(orders[0].id)}`}
          className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-cream-dark p-5 transition-colors hover:border-primary"
        >
          <div>
            <p className="eyebrow text-muted">Latest order</p>
            <p className="mt-1 font-display text-2xl">#{orderNumber(orders[0].id)}</p>
            <p className="text-sm text-muted">
              {orders[0].items.reduce((n, it) => n + it.qty, 0)} item(s) ·{" "}
              {formatINR(orders[0].total)}
            </p>
          </div>
          <div className="text-right">
            <span className="rounded-full bg-sage px-3 py-1 text-sm text-primary">
              {STATUS_LABEL[orders[0].status] ?? orders[0].status}
            </span>
            <p className="mt-2 text-xs text-primary">View &amp; track →</p>
          </div>
        </Link>
      ) : null}

      {/* Addresses */}
      <section className="mt-12">
        <h2 className="font-display text-2xl">Saved addresses</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {addresses.map((a) => (
            <div key={a.id} className="rounded-card border border-line p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium">{a.name}</span>
                {a.isDefault ? (
                  <span className="rounded-full bg-sage px-2 py-0.5 text-xs text-primary">
                    Default
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-muted">
                {a.address}, {a.city}, {a.state} — {a.pincode}
              </p>
              <p className="text-muted">{a.phone}</p>
              <div className="mt-3 flex gap-3 text-xs">
                {!a.isDefault ? (
                  <button
                    type="button"
                    disabled={mutating !== null}
                    onClick={() =>
                      mutate(`addr-default-${a.id}`, () =>
                        api(`/account/addresses/${a.id}/default`, { method: "POST" }),
                      )
                    }
                    className="text-primary hover:underline disabled:opacity-60"
                  >
                    Set default
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={mutating !== null}
                  onClick={() =>
                    mutate(`addr-delete-${a.id}`, () =>
                      api(`/account/addresses/${a.id}`, { method: "DELETE" }),
                    )
                  }
                  className="text-berry hover:underline disabled:opacity-60"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>

        <details ref={detailsRef} className="mt-4 rounded-card border border-line p-4">
          <summary className="cursor-pointer text-sm font-medium text-primary">
            + Add a new address
          </summary>
          <form
            key={addFormKey}
            onSubmit={handleAddAddress}
            className="mt-4 grid gap-3 sm:grid-cols-2"
          >
            <label className="block">
              <span className="text-sm">Full name</span>
              <input
                name="name"
                className={field}
                defaultValue={user.name}
                required
              />
            </label>
            <label className="block">
              <span className="text-sm">Phone</span>
              <input
                name="phone"
                className={field}
                defaultValue={user.phone ?? ""}
                required
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-sm">Address</span>
              <input name="address" className={field} required />
            </label>
            <label className="block">
              <span className="text-sm">City</span>
              <input name="city" className={field} required />
            </label>
            <label className="block">
              <span className="text-sm">State</span>
              <input name="state" className={field} required />
            </label>
            <label className="block">
              <span className="text-sm">Pincode</span>
              <input
                name="pincode"
                inputMode="numeric"
                maxLength={6}
                className={field}
                required
              />
            </label>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name="isDefault" className="accent-primary" />
              Set as default
            </label>
            <button
              type="submit"
              disabled={mutating === "add-address"}
              className="w-fit rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark disabled:opacity-60"
            >
              {mutating === "add-address" ? "Saving…" : "Save address"}
            </button>
          </form>
        </details>
      </section>

      {/* Signed-in devices */}
      <section className="mt-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl">Signed-in devices</h2>
          {hasOtherSessions ? (
            <button
              type="button"
              disabled={mutating !== null}
              onClick={() =>
                mutate("revoke-others", () =>
                  api("/account/sessions/revoke-others", { method: "POST" }),
                )
              }
              className="rounded-full border border-line px-4 py-1.5 text-sm transition-colors hover:border-primary hover:text-primary disabled:opacity-60"
            >
              Sign out other devices
            </button>
          ) : null}
        </div>
        {sessions.length === 0 ? (
          <p className="mt-4 text-muted">No active sessions found.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {sessions.map((s) => (
              <li
                key={s.jti}
                className="flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <div>
                  <p className="font-medium">
                    {deviceLabel(s.userAgent)}
                    {s.current ? (
                      <span className="ml-2 rounded-full bg-sage px-2 py-0.5 text-xs text-primary">
                        This device
                      </span>
                    ) : null}
                  </p>
                  <p className="text-sm text-muted">
                    {s.ip ? `${s.ip} · ` : ""}Signed in{" "}
                    {new Date(s.createdAt).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </div>
                {!s.current ? (
                  <button
                    type="button"
                    disabled={mutating !== null}
                    onClick={() =>
                      mutate(`session-${s.jti}`, () =>
                        api(`/account/sessions/${s.jti}`, { method: "DELETE" }),
                      )
                    }
                    className="text-sm text-berry hover:underline disabled:opacity-60"
                  >
                    Sign out
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Orders */}
      <section className="mt-12">
        <h2 className="font-display text-2xl">Order history</h2>
        {orders.length === 0 ? (
          <p className="mt-4 text-muted">You haven&apos;t placed any orders yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {orders.map((o) => (
              <li key={o.id} className="py-4">
                <div className="flex items-center justify-between">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link
                      to={`/account/orders/${orderNumber(o.id)}`}
                      className="font-medium hover:text-primary"
                    >
                      #{orderNumber(o.id)}
                    </Link>
                    <span className="text-sm text-muted">
                      ·{" "}
                      {new Date(o.createdAt).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                    <span className="rounded-full bg-sage px-2 py-0.5 text-xs text-primary">
                      {STATUS_LABEL[o.status] ?? o.status}
                    </span>
                  </div>
                  <div className="text-right">
                    <div className="font-medium">{formatINR(o.total)}</div>
                    <Link
                      to={`/account/orders/${orderNumber(o.id)}`}
                      className="text-xs text-primary hover:underline"
                    >
                      View &amp; track →
                    </Link>
                  </div>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {o.items
                    .map(
                      (it) =>
                        `${it.qty}× ${it.name}${it.variantLabel ? ` (${it.variantLabel})` : ""}`,
                    )
                    .join(", ")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function AccountRoute() {
  return (
    <RequireRole role="customer">
      <AccountContent />
    </RequireRole>
  );
}
