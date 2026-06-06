import { desc } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, orders } from "@/lib/db/schema";
import { formatINR } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminCustomersPage() {
  const [people, allOrders] = await Promise.all([
    db.select().from(users).orderBy(desc(users.createdAt)),
    db.select().from(orders),
  ]);

  // Aggregate order stats per registered user.
  const stats = new Map<number, { count: number; spent: number }>();
  for (const o of allOrders) {
    if (o.userId == null) continue;
    const s = stats.get(o.userId) ?? { count: 0, spent: 0 };
    s.count += 1;
    if (o.paymentStatus === "paid") s.spent += o.total;
    stats.set(o.userId, s);
  }

  const guestOrders = allOrders.filter((o) => o.userId == null).length;

  return (
    <div>
      <h1 className="font-display text-4xl">Customers</h1>
      <p className="mt-2 text-sm text-muted">
        {people.length} registered · {guestOrders} guest orders
      </p>

      {people.length === 0 ? (
        <p className="mt-10 text-muted">No registered customers yet.</p>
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
    </div>
  );
}
