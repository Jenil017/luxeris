import Link from "next/link";
import { sql, eq, lt, desc, and } from "drizzle-orm";
import { db } from "@/lib/db";
import { products, orders, users } from "@/lib/db/schema";
import { formatINR } from "@/lib/format";
import { orderNumber } from "@/lib/orders";

export const dynamic = "force-dynamic";

async function count(table: typeof products | typeof orders | typeof users) {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(table);
  return r.n;
}

export default async function AdminDashboard() {
  const [productCount, orderCount, userCount] = await Promise.all([
    count(products),
    count(orders),
    count(users),
  ]);
  const [rev] = await db
    .select({ n: sql<number>`coalesce(sum(${orders.total}),0)::int` })
    .from(orders)
    .where(eq(orders.paymentStatus, "paid"));
  const lowStock = await db
    .select()
    .from(products)
    .where(and(eq(products.active, true), lt(products.stock, 10)))
    .orderBy(products.stock);
  const recent = await db
    .select()
    .from(orders)
    .orderBy(desc(orders.createdAt))
    .limit(6);

  const stats = [
    { label: "Paid revenue", value: formatINR(rev.n) },
    { label: "Orders", value: String(orderCount) },
    { label: "Products", value: String(productCount) },
    { label: "Customers", value: String(userCount) },
  ];

  return (
    <div>
      <h1 className="font-display text-4xl">Dashboard</h1>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-card border border-line bg-cream-dark p-5">
            <p className="text-sm text-muted">{s.label}</p>
            <p className="mt-1 font-display text-3xl">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <section>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl">Recent orders</h2>
            <Link href="/admin/orders" className="text-sm text-primary hover:underline">
              All orders
            </Link>
          </div>
          {recent.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No orders yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {recent.map((o) => (
                <li key={o.id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <span className="font-medium">#{orderNumber(o.id)}</span>
                    <span className="text-muted"> · {o.customerName}</span>
                  </div>
                  <div className="text-right">
                    <div className="font-medium">{formatINR(o.total)}</div>
                    <div className="text-xs text-muted">{o.status}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl">Low stock</h2>
            <Link href="/admin/products" className="text-sm text-primary hover:underline">
              All products
            </Link>
          </div>
          {lowStock.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Everything well stocked.</p>
          ) : (
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {lowStock.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-3 text-sm">
                  <Link href={`/admin/products/${p.id}`} className="hover:text-primary">
                    {p.name}
                  </Link>
                  <span className="font-medium text-berry">{p.stock} left</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
