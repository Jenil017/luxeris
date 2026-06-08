import { desc, ilike, inArray, isNull, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, orders } from "@/lib/db/schema";
import { formatINR } from "@/lib/format";
import { AdminSearch, AdminPager } from "@/components/admin/table-toolbar";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;

export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const page = Math.max(1, Number(sp.page) || 1);
  const where = q
    ? or(
        ilike(users.name, `%${q}%`),
        ilike(users.email, `%${q}%`),
        ilike(users.phone, `%${q}%`),
      )
    : undefined;

  const [total, guestOrders, people] = await Promise.all([
    db.$count(users, where),
    db.$count(orders, isNull(orders.userId)),
    db
      .select()
      .from(users)
      .where(where)
      .orderBy(desc(users.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
  ]);

  // Order stats only for the customers shown on this page.
  const ids = people.map((u) => u.id);
  const theirOrders = ids.length
    ? await db.select().from(orders).where(inArray(orders.userId, ids))
    : [];
  const stats = new Map<number, { count: number; spent: number }>();
  for (const o of theirOrders) {
    if (o.userId == null) continue;
    const s = stats.get(o.userId) ?? { count: 0, spent: 0 };
    s.count += 1;
    if (o.paymentStatus === "paid") s.spent += o.total;
    stats.set(o.userId, s);
  }

  return (
    <div>
      <h1 className="font-display text-4xl">Customers</h1>
      <p className="mt-2 text-sm text-muted">
        {total} registered · {guestOrders} guest orders
      </p>

      <div className="mt-6">
        <AdminSearch q={q} placeholder="Search by name, email or phone…" />
      </div>

      {people.length === 0 ? (
        <p className="mt-10 text-muted">
          {q ? "No customers match your search." : "No registered customers yet."}
        </p>
      ) : (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line text-left text-muted">
                <th className="py-3 pr-4 font-medium">Name</th>
                <th className="py-3 pr-4 font-medium">Email</th>
                <th className="py-3 pr-4 font-medium">Phone</th>
                <th className="py-3 pr-4 font-medium">Joined</th>
                <th className="py-3 pr-4 font-medium">Orders</th>
                <th className="py-3 pr-4 font-medium">Spent</th>
              </tr>
            </thead>
            <tbody>
              {people.map((u) => {
                const s = stats.get(u.id) ?? { count: 0, spent: 0 };
                return (
                  <tr key={u.id} className="border-b border-line">
                    <td className="py-3 pr-4 font-medium">{u.name}</td>
                    <td className="py-3 pr-4 text-muted">{u.email}</td>
                    <td className="py-3 pr-4 text-muted">{u.phone ?? "—"}</td>
                    <td className="py-3 pr-4 text-muted">
                      {new Date(u.createdAt).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="py-3 pr-4">{s.count}</td>
                    <td className="py-3 pr-4 font-medium">{formatINR(s.spent)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <AdminPager
        basePath="/admin/customers"
        q={q}
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
      />
    </div>
  );
}
