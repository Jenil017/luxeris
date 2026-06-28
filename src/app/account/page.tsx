import { redirect } from "next/navigation";
import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, addresses, orders, orderItems } from "@/lib/db/schema";
import { getSession, listSessions } from "@/lib/session";
import { logout } from "@/lib/actions/auth";
import {
  addAddress,
  deleteAddress,
  setDefaultAddress,
  revokeDeviceSession,
  signOutOtherDevices,
} from "@/lib/actions/account";
import { formatINR } from "@/lib/format";
import { orderNumber, STATUS_LABEL } from "@/lib/orders";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Account" };

const field =
  "mt-1 w-full rounded-lg border border-line bg-cream px-3 py-2 text-sm outline-none focus:border-primary";

// Friendly label from a raw User-Agent string.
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

export default async function AccountPage() {
  const session = await getSession();
  if (!session || session.role !== "customer") redirect("/login?next=/account");
  const userId = Number(session.sub);
  const currentJti = String(session.jti || "");

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) redirect("/login");

  const userSessions = await listSessions(userId);
  const hasOtherSessions = userSessions.some((s) => s.jti !== currentJti);

  const addrs = await db
    .select()
    .from(addresses)
    .where(eq(addresses.userId, userId))
    .orderBy(desc(addresses.isDefault));

  const myOrders = await db
    .select()
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt));

  const oids = myOrders.map((o) => o.id);
  const items = oids.length
    ? await db.select().from(orderItems).where(inArray(orderItems.orderId, oids))
    : [];
  const itemsByOrder = new Map<number, typeof items>();
  for (const it of items) {
    const l = itemsByOrder.get(it.orderId) ?? [];
    l.push(it);
    itemsByOrder.set(it.orderId, l);
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl">Hello, {user.name}</h1>
          <p className="mt-1 text-muted">{user.email}</p>
        </div>
        <form action={logout}>
          <button
            type="submit"
            className="rounded-full border border-line px-5 py-2 text-sm transition-colors hover:border-primary hover:text-primary"
          >
            Sign out
          </button>
        </form>
      </div>

      {/* Latest order — quick-glance status + jump straight to tracking */}
      {myOrders.length > 0 ? (
        <Link
          href={`/account/orders/${orderNumber(myOrders[0].id)}`}
          className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-cream-dark p-5 transition-colors hover:border-primary"
        >
          <div>
            <p className="eyebrow text-muted">Latest order</p>
            <p className="mt-1 font-display text-2xl">
              #{orderNumber(myOrders[0].id)}
            </p>
            <p className="text-sm text-muted">
              {(itemsByOrder.get(myOrders[0].id) ?? []).reduce(
                (n, it) => n + it.qty,
                0,
              )}{" "}
              item(s) · {formatINR(myOrders[0].total)}
            </p>
          </div>
          <div className="text-right">
            <span className="rounded-full bg-sage px-3 py-1 text-sm text-primary">
              {STATUS_LABEL[myOrders[0].status] ?? myOrders[0].status}
            </span>
            <p className="mt-2 text-xs text-primary">View &amp; track →</p>
          </div>
        </Link>
      ) : null}

      {/* Addresses */}
      <section className="mt-12">
        <h2 className="font-display text-2xl">Saved addresses</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {addrs.map((a) => (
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
                  <form action={setDefaultAddress}>
                    <input type="hidden" name="id" value={a.id} />
                    <button type="submit" className="text-primary hover:underline">
                      Set default
                    </button>
                  </form>
                ) : null}
                <form action={deleteAddress}>
                  <input type="hidden" name="id" value={a.id} />
                  <button type="submit" className="text-berry hover:underline">
                    Delete
                  </button>
                </form>
              </div>
            </div>
          ))}
        </div>

        <details className="mt-4 rounded-card border border-line p-4">
          <summary className="cursor-pointer text-sm font-medium text-primary">
            + Add a new address
          </summary>
          <form action={addAddress} className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm">Full name</span>
              <input name="name" className={field} defaultValue={user.name} required />
            </label>
            <label className="block">
              <span className="text-sm">Phone</span>
              <input name="phone" className={field} defaultValue={user.phone ?? ""} required />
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
              <input name="pincode" inputMode="numeric" maxLength={6} className={field} required />
            </label>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name="isDefault" className="accent-primary" />
              Set as default
            </label>
            <button
              type="submit"
              className="w-fit rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
            >
              Save address
            </button>
          </form>
        </details>
      </section>

      {/* Signed-in devices */}
      <section className="mt-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl">Signed-in devices</h2>
          {hasOtherSessions ? (
            <form action={signOutOtherDevices}>
              <button
                type="submit"
                className="rounded-full border border-line px-4 py-1.5 text-sm transition-colors hover:border-primary hover:text-primary"
              >
                Sign out other devices
              </button>
            </form>
          ) : null}
        </div>
        {userSessions.length === 0 ? (
          <p className="mt-4 text-muted">No active sessions found.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {userSessions.map((s) => {
              const current = s.jti === currentJti;
              return (
                <li
                  key={s.jti}
                  className="flex flex-wrap items-center justify-between gap-3 py-4"
                >
                  <div>
                    <p className="font-medium">
                      {deviceLabel(s.userAgent)}
                      {current ? (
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
                  {!current ? (
                    <form action={revokeDeviceSession}>
                      <input type="hidden" name="jti" value={s.jti} />
                      <button
                        type="submit"
                        className="text-sm text-berry hover:underline"
                      >
                        Sign out
                      </button>
                    </form>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Orders */}
      <section className="mt-12">
        <h2 className="font-display text-2xl">Order history</h2>
        {myOrders.length === 0 ? (
          <p className="mt-4 text-muted">You haven&apos;t placed any orders yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {myOrders.map((o) => (
              <li key={o.id} className="py-4">
                <div className="flex items-center justify-between">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link
                      href={`/account/orders/${orderNumber(o.id)}`}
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
                      href={`/account/orders/${orderNumber(o.id)}`}
                      className="text-xs text-primary hover:underline"
                    >
                      View &amp; track →
                    </Link>
                  </div>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {(itemsByOrder.get(o.id) ?? [])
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
