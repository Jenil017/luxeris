import Link from "next/link";
import { desc, ilike, inArray, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { orders, orderItems } from "@/lib/db/schema";
import { formatINR } from "@/lib/format";
import { orderNumber, STATUS_LABEL } from "@/lib/orders";
import { AdminSearch, AdminPager } from "@/components/admin/table-toolbar";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const page = Math.max(1, Number(sp.page) || 1);
  const where = q
    ? or(
        ilike(orders.customerName, `%${q}%`),
        ilike(orders.email, `%${q}%`),
        ilike(orders.phone, `%${q}%`),
      )
    : undefined;

  const total = await db.$count(orders, where);
  const rows = await db
    .select()
    .from(orders)
    .where(where)
    .orderBy(desc(orders.createdAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);

  const ids = rows.map((o) => o.id);
  const items = ids.length
    ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ids))
    : [];
  const countByOrder = new Map<number, number>();
  for (const it of items) {
    countByOrder.set(it.orderId, (countByOrder.get(it.orderId) ?? 0) + it.qty);
  }

  return (
    <div>
      <h1 className="font-display text-4xl">Orders</h1>
      <p className="mt-2 text-sm text-muted">{total} orders</p>

      <div className="mt-6">
        <AdminSearch q={q} placeholder="Search by customer name, email or phone…" />
      </div>

      {rows.length === 0 ? (
        <p className="mt-10 text-muted">
          {q ? "No orders match your search." : "No orders yet."}
        </p>
      ) : (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line text-left text-muted">
                <th className="py-3 pr-4 font-medium">Order</th>
                <th className="py-3 pr-4 font-medium">Date</th>
                <th className="py-3 pr-4 font-medium">Customer</th>
                <th className="py-3 pr-4 font-medium">Items</th>
                <th className="py-3 pr-4 font-medium">Total</th>
                <th className="py-3 pr-4 font-medium">Payment</th>
                <th className="py-3 pr-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id} className="border-b border-line hover:bg-cream-dark/40">
                  <td className="py-3 pr-4">
                    <Link
                      href={`/admin/orders/${o.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      #{orderNumber(o.id)}
                    </Link>
                  </td>
                  <td className="py-3 pr-4 text-muted">
                    {new Date(o.createdAt).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                    })}
                  </td>
                  <td className="py-3 pr-4">
                    <div>{o.customerName}</div>
                    <div className="text-xs text-muted">{o.phone}</div>
                  </td>
                  <td className="py-3 pr-4 text-muted">
                    {countByOrder.get(o.id) ?? 0}
                  </td>
                  <td className="py-3 pr-4 font-medium">{formatINR(o.total)}</td>
                  <td className="py-3 pr-4">
                    <span className="uppercase">{o.paymentMethod}</span>
                    <div className="text-xs text-muted">{o.paymentStatus}</div>
                  </td>
                  <td className="py-3 pr-4">
                    <span className="rounded-full bg-cream-dark px-2.5 py-1 text-xs">
                      {STATUS_LABEL[o.status] ?? o.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AdminPager
        basePath="/admin/orders"
        q={q}
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
      />
    </div>
  );
}
