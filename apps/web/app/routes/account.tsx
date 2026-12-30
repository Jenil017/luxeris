import type { Route } from "./+types/account";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { api, signOut } from "@lux/ui/api";
import { showError } from "@lux/ui/error-dialog";
import RequireRole from "@lux/ui/require-role";
import { BagIcon, LockIcon, TruckIcon, UserIcon, WhatsAppIcon } from "@lux/ui/icons";
import { formatINR, normalizeIndianPhone } from "@lux/core/format";
import { FINAL_STATUSES, orderNumber, STATUS_LABEL } from "@lux/core/orders";
import { STATE_NAMES } from "@lux/core/store";
import { pageMeta } from "~/lib/meta";

export const meta: Route.MetaFunction = () => pageMeta({ title: "My account", noindex: true });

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
  slug: string;
  name: string;
  variantLabel: string | null;
  qty: number;
  price: number;
  image: string | null;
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
  id: string;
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

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Dot colour for an order status: done, stopped, or on its way. */
function statusTone(status: string): string {
  if (status === "delivered") return "bg-leaf";
  if (status === "cancelled" || status === "rto") return "bg-berry";
  return "bg-gold";
}

type Tab = "orders" | "addresses" | "security";
const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: "orders", label: "My orders", icon: <BagIcon size={18} /> },
  { id: "addresses", label: "Addresses", icon: <TruckIcon size={18} /> },
  { id: "security", label: "Login & security", icon: <LockIcon size={18} /> },
];

type OrderFilter = "all" | "active" | "delivered" | "cancelled";
const FILTERS: { id: OrderFilter; label: string; match: (s: string) => boolean }[] = [
  { id: "all", label: "All", match: () => true },
  { id: "active", label: "In progress", match: (s) => !FINAL_STATUSES.includes(s) },
  { id: "delivered", label: "Delivered", match: (s) => s === "delivered" },
  { id: "cancelled", label: "Cancelled", match: (s) => s === "cancelled" || s === "rto" },
];

const field =
  "mt-1.5 min-h-12 w-full rounded-xl border border-line-strong bg-cream px-4 text-base outline-none transition-colors focus:border-ink sm:text-sm";
const outlineBtn =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-line-strong px-4 text-sm font-medium transition-colors hover:border-ink disabled:opacity-60";
const primaryBtn =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark disabled:opacity-60";

/* --------------------------------------------------------- Account page */

function AccountContent() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.some((t) => t.id === params.get("tab")) ? (params.get("tab") as Tab) : "orders";
  const [data, setData] = useState<AccountData | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [mutating, setMutating] = useState<string | null>(null);

  useEffect(() => {
    api<AccountData>("/account")
      .then(setData)
      .catch(() => setLoadError(true));
  }, []);

  /** Runs a change, then reloads the account. Returns whether it worked. */
  async function mutate(id: string, fn: () => Promise<unknown>): Promise<boolean> {
    setMutating(id);
    try {
      await fn();
      setData(await api<AccountData>("/account"));
      return true;
    } catch (err) {
      showError(err);
      return false;
    } finally {
      setMutating(null);
    }
  }

  async function handleLogout() {
    await signOut();
    navigate("/");
  }

  const openTab = (id: Tab) => setParams(id === "orders" ? {} : { tab: id }, { preventScrollReset: true });

  if (loadError) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center sm:px-6">
        <p className="text-muted">We couldn&apos;t load your account.</p>
        <button type="button" onClick={() => window.location.reload()} className={`${outlineBtn} mt-4`}>
          Try again
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[260px_1fr]">
        <div className="h-48 animate-pulse rounded-card bg-cream-dark" />
        <div className="space-y-4">
          <div className="h-8 w-48 animate-pulse rounded bg-cream-dark" />
          <div className="h-40 animate-pulse rounded-card bg-cream-dark" />
          <div className="h-40 animate-pulse rounded-card bg-cream-dark" />
        </div>
      </div>
    );
  }

  const { user, addresses, orders, sessions } = data;
  const counts: Record<Tab, number | null> = { orders: orders.length, addresses: addresses.length, security: null };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-10">
        {/* Sidebar: who you are, and where to go */}
        <aside className="min-w-0 lg:sticky lg:top-28 lg:self-start">
          <div className="flex items-center gap-3 rounded-card border border-line bg-cream-dark p-4">
            <span
              aria-hidden
              className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary font-display text-lg text-cream"
            >
              {user.name.trim().charAt(0).toUpperCase() || <UserIcon size={20} />}
            </span>
            <div className="min-w-0">
              <p className="text-xs text-muted">Hello,</p>
              <p className="truncate font-medium">{user.name}</p>
            </div>
          </div>

          <nav aria-label="Account" className="mt-3">
            {/* Phones: a scrollable row of chips. Desktop: a vertical menu. */}
            <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:block lg:space-y-1 lg:overflow-visible lg:px-0">
              {TABS.map((t) => (
                <li key={t.id} className="shrink-0">
                  <button
                    type="button"
                    aria-current={tab === t.id ? "page" : undefined}
                    onClick={() => openTab(t.id)}
                    className={`flex min-h-11 w-full items-center gap-3 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors lg:rounded-xl lg:border-transparent ${
                      tab === t.id ? "border-primary bg-sage/50 text-primary" : "border-line text-ink hover:bg-cream-dark"
                    }`}
                  >
                    <span className="hidden lg:inline">{t.icon}</span>
                    {t.label}
                    {counts[t.id] ? <span className="ml-auto text-xs tabular-nums text-muted">{counts[t.id]}</span> : null}
                  </button>
                </li>
              ))}
              <li className="hidden lg:block">
                <Link
                  to="/contact"
                  className="flex min-h-11 items-center gap-3 rounded-xl px-4 text-sm font-medium transition-colors hover:bg-cream-dark"
                >
                  <WhatsAppIcon size={18} />
                  Help &amp; support
                </Link>
              </li>
              <li className="hidden lg:block lg:border-t lg:border-line lg:pt-1">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl px-4 text-sm font-medium text-berry transition-colors hover:bg-cream-dark"
                >
                  Sign out
                </button>
              </li>
            </ul>
          </nav>
        </aside>

        <div className="min-w-0">
          {tab === "orders" ? (
            <OrdersSection orders={orders} />
          ) : tab === "addresses" ? (
            <AddressesSection user={user} addresses={addresses} mutating={mutating} mutate={mutate} />
          ) : (
            <SecuritySection user={user} sessions={sessions} mutating={mutating} mutate={mutate} />
          )}

          {/* On phones the sidebar's help and sign-out move to the end of the page. */}
          <div className="mt-10 flex flex-wrap gap-3 border-t border-line pt-6 lg:hidden">
            <Link to="/contact" className={outlineBtn}>
              Help &amp; support
            </Link>
            <button type="button" onClick={handleLogout} className={`${outlineBtn} text-berry`}>
              Sign out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Orders */

function OrdersSection({ orders }: { orders: Order[] }) {
  const [filter, setFilter] = useState<OrderFilter>("all");
  const match = FILTERS.find((f) => f.id === filter)?.match ?? (() => true);
  const shown = orders.filter((o) => match(o.status));

  return (
    <section aria-labelledby="orders-title">
      <h1 id="orders-title" className="font-display text-3xl">
        My orders
      </h1>

      {orders.length === 0 ? (
        <div className="mt-6 rounded-card border border-dashed border-line-strong px-6 py-12 text-center">
          <BagIcon size={32} className="mx-auto text-muted" />
          <p className="mt-3 font-medium">No orders yet</p>
          <p className="mt-1 text-sm text-muted">When you place an order, you can track it here.</p>
          <Link to="/shop" className={`${primaryBtn} mt-5`}>
            Start shopping
          </Link>
        </div>
      ) : (
        <>
          <div role="group" aria-label="Filter orders" className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`min-h-10 shrink-0 rounded-full border px-4 text-sm transition-colors ${
                  filter === f.id ? "border-ink bg-ink text-cream" : "border-line hover:border-line-strong"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <p className="mt-6 rounded-card border border-line px-4 py-8 text-center text-sm text-muted">
              No {FILTERS.find((f) => f.id === filter)?.label.toLowerCase()} orders.
            </p>
          ) : (
            <ul className="mt-5 space-y-4">
              {shown.map((o) => (
                <OrderCard key={o.id} order={o} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function OrderCard({ order: o }: { order: Order }) {
  const number = orderNumber(o.id);
  const href = `/account/orders/${number}`;
  const open = !FINAL_STATUSES.includes(o.status);
  return (
    <li className="overflow-hidden rounded-card border border-line">
      {/* Amazon-style header strip: when, how much, which order. */}
      <div className="flex flex-wrap items-center gap-x-8 gap-y-2 bg-cream-dark px-4 py-3 text-xs sm:px-5">
        <div>
          <p className="text-muted">Order placed</p>
          <p className="mt-0.5 font-medium text-ink">{shortDate(o.createdAt)}</p>
        </div>
        <div>
          <p className="text-muted">Total</p>
          <p className="mt-0.5 font-medium tabular-nums text-ink">{formatINR(o.total)}</p>
        </div>
        <div className="ml-auto text-right">
          <p className="text-muted">Order #{number}</p>
          <Link to={href} className="mt-0.5 inline-block font-medium text-primary underline-offset-4 hover:underline">
            View details
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-medium">
            <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${statusTone(o.status)}`} />
            {STATUS_LABEL[o.status] ?? o.status}
          </p>
          <ul className="mt-3 space-y-3">
            {o.items.map((it) => (
              <li key={it.id} className="flex items-center gap-3">
                <Link
                  to={`/products/${it.slug}`}
                  className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-line bg-cream-dark"
                >
                  {it.image ? (
                    <img src={it.image} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
                  ) : null}
                </Link>
                <div className="min-w-0 text-sm">
                  <Link to={`/products/${it.slug}`} className="line-clamp-2 font-medium hover:text-primary">
                    {it.name}
                  </Link>
                  <p className="mt-0.5 text-xs text-muted">
                    {it.variantLabel ? `${it.variantLabel} · ` : ""}Qty {it.qty} · {formatINR(it.price * it.qty)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 sm:w-44 sm:flex-col">
          <Link to={href} className={`${open ? primaryBtn : outlineBtn} flex-1 sm:flex-none`}>
            {open ? "Track order" : "View order"}
          </Link>
          {o.items[0] ? (
            <Link to={`/products/${o.items[0].slug}`} className={`${outlineBtn} flex-1 sm:flex-none`}>
              Buy it again
            </Link>
          ) : null}
        </div>
      </div>
    </li>
  );
}

/* ------------------------------------------------------------- Addresses */

type Mutate = (id: string, fn: () => Promise<unknown>) => Promise<boolean>;

function AddressesSection({
  user,
  addresses,
  mutating,
  mutate,
}: {
  user: AccountUser;
  addresses: Address[];
  mutating: string | null;
  mutate: Mutate;
}) {
  const [adding, setAdding] = useState(addresses.length === 0);

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (await mutate("add-address", () => api("/account/addresses", { method: "POST", body: fd }))) setAdding(false);
  }

  return (
    <section aria-labelledby="addr-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="addr-title" className="font-display text-3xl">
          Addresses
        </h1>
        {!adding ? (
          <button type="button" onClick={() => setAdding(true)} className={outlineBtn}>
            + Add address
          </button>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-muted">The address you use at checkout is saved here automatically.</p>

      {adding ? (
        <form onSubmit={add} className="mt-5 grid gap-4 rounded-card border border-line p-4 sm:grid-cols-2 sm:p-5">
          <h2 className="font-medium sm:col-span-2">New address</h2>
          <label className="block">
            <span className="text-sm font-medium">Full name</span>
            <input name="name" autoComplete="name" className={field} defaultValue={user.name} required maxLength={120} />
          </label>
          <label className="block">
            <span className="text-sm font-medium">Mobile number</span>
            <input
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              className={field}
              defaultValue={user.phone ?? ""}
              required
              pattern="[6-9][0-9]{9}"
              title="A 10-digit mobile number starting with 6, 7, 8 or 9"
              onChange={(e) => (e.currentTarget.value = normalizeIndianPhone(e.currentTarget.value))}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-sm font-medium">House no., building, street, area</span>
            <input name="address" autoComplete="street-address" className={field} required maxLength={300} />
          </label>
          <label className="block">
            <span className="text-sm font-medium">City</span>
            <input name="city" autoComplete="address-level2" className={field} required maxLength={80} />
          </label>
          <label className="block">
            <span className="text-sm font-medium">State</span>
            <select name="state" autoComplete="address-level1" className={field} required defaultValue="">
              <option value="" disabled>
                Choose state
              </option>
              {STATE_NAMES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium">Pincode</span>
            <input
              name="pincode"
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={6}
              pattern="[0-9]{6}"
              title="Your 6-digit pincode"
              className={field}
              required
            />
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 self-end text-sm">
            <input type="checkbox" name="isDefault" className="size-5 accent-primary" defaultChecked={addresses.length === 0} />
            Make this my default address
          </label>
          <div className="flex gap-3 sm:col-span-2">
            <button type="submit" disabled={mutating === "add-address"} className={primaryBtn}>
              {mutating === "add-address" ? "Saving…" : "Save address"}
            </button>
            {addresses.length > 0 ? (
              <button type="button" onClick={() => setAdding(false)} className={outlineBtn}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      ) : null}

      {addresses.length > 0 ? (
        <ul className="mt-5 grid gap-4 sm:grid-cols-2">
          {addresses.map((a) => (
            <li key={a.id} className={`flex flex-col rounded-card border p-4 text-sm sm:p-5 ${a.isDefault ? "border-primary" : "border-line"}`}>
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium">{a.name}</p>
                {a.isDefault ? <span className="shrink-0 rounded-full bg-sage px-2.5 py-0.5 text-xs font-medium text-primary">Default</span> : null}
              </div>
              <p className="mt-1.5 break-words text-muted">
                {a.address}
                <br />
                {a.city}, {a.state} {a.pincode}
              </p>
              <p className="mt-1 tabular-nums text-muted">Phone: {a.phone}</p>
              <div className="mt-auto flex gap-4 pt-4">
                {!a.isDefault ? (
                  <button
                    type="button"
                    disabled={mutating !== null}
                    onClick={() => mutate(`addr-default-${a.id}`, () => api(`/account/addresses/${a.id}/default`, { method: "POST" }))}
                    className="min-h-11 font-medium text-primary underline-offset-4 hover:underline disabled:opacity-60"
                  >
                    Set as default
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={mutating !== null}
                  onClick={() => {
                    if (window.confirm("Remove this address?"))
                      void mutate(`addr-delete-${a.id}`, () => api(`/account/addresses/${a.id}`, { method: "DELETE" }));
                  }}
                  className="min-h-11 font-medium text-berry underline-offset-4 hover:underline disabled:opacity-60"
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/* -------------------------------------------------------------- Security */

function SecuritySection({
  user,
  sessions,
  mutating,
  mutate,
}: {
  user: AccountUser;
  sessions: DeviceSession[];
  mutating: string | null;
  mutate: Mutate;
}) {
  const hasOthers = sessions.some((s) => !s.current);
  return (
    <section aria-labelledby="sec-title">
      <h1 id="sec-title" className="font-display text-3xl">
        Login &amp; security
      </h1>

      <dl className="mt-5 divide-y divide-line rounded-card border border-line text-sm">
        {[
          ["Name", user.name],
          ["Email", user.email],
          ["Mobile number", user.phone || "Not added"],
        ].map(([k, v]) => (
          <div key={k} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-4 py-3.5 sm:px-5">
            <dt className="text-muted">{k}</dt>
            <dd className="min-w-0 break-words font-medium">{v}</dd>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-5">
          <span className="text-muted">Password</span>
          <Link to="/forgot-password" className="min-h-11 content-center font-medium text-primary underline-offset-4 hover:underline">
            Change password
          </Link>
        </div>
      </dl>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl">Signed-in devices</h2>
        {hasOthers ? (
          <button
            type="button"
            disabled={mutating !== null}
            onClick={() => mutate("revoke-others", () => api("/account/sessions/revoke-others", { method: "POST" }))}
            className={outlineBtn}
          >
            Sign out other devices
          </button>
        ) : null}
      </div>
      {sessions.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No active sessions found.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line rounded-card border border-line">
          {sessions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {deviceLabel(s.userAgent)}
                  {s.current ? <span className="rounded-full bg-sage px-2 py-0.5 text-xs text-primary">This device</span> : null}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {s.ip ? `${s.ip} · ` : ""}Signed in {shortDate(s.createdAt)}
                </p>
              </div>
              {!s.current ? (
                <button
                  type="button"
                  disabled={mutating !== null}
                  onClick={() => mutate(`session-${s.id}`, () => api(`/account/sessions/${s.id}`, { method: "DELETE" }))}
                  className="min-h-11 text-sm font-medium text-berry underline-offset-4 hover:underline disabled:opacity-60"
                >
                  Sign out
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function AccountRoute() {
  return (
    <RequireRole role="customer">
      <AccountContent />
    </RequireRole>
  );
}
