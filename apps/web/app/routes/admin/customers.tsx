import type { Route } from "./+types/customers";
import { pageMeta } from "~/lib/meta";
import { formatINR } from "@lux/core/format";
import { AdminSearch, AdminPager } from "~/components/admin/table-toolbar";
import { useAdminList } from "~/lib/use-admin-list";

export const meta: Route.MetaFunction = () =>
  pageMeta({ title: "Customers · Admin", noindex: true });

interface CustomerRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  createdAt: string;
  count: number;
  spent: number;
}

interface CustomersPage {
  total: number;
  page: number;
  pageSize: number;
  guestOrders: number;
  rows: CustomerRow[];
}

export default function AdminCustomersPage() {
  const { q, data, error } = useAdminList<CustomersPage>("/admin/customers", "Failed to load customers.");

  return (
    <div>
      <h1 className="font-display text-4xl">Customers</h1>
      {data ? (
        <p className="mt-2 text-sm text-muted">
          {data.total} registered · {data.guestOrders} guest orders
        </p>
      ) : (
        <div className="mt-2 h-4 w-40 animate-pulse rounded bg-cream-dark" />
      )}

      <div className="mt-6">
        <AdminSearch q={q} placeholder="Search by name, email or phone…" />
      </div>

      {error ? (
        <p className="mt-10 text-sm text-berry">{error}</p>
      ) : !data ? (
        <div className="mt-8 space-y-3">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="h-12 animate-pulse rounded bg-cream-dark" />
          ))}
        </div>
      ) : data.rows.length === 0 ? (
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
              {data.rows.map((u) => (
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
                  <td className="py-3 pr-4">{u.count}</td>
                  <td className="py-3 pr-4 font-medium">{formatINR(u.spent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data ? (
        <AdminPager
          basePath="/admin/customers"
          q={q}
          page={data.page}
          pageSize={data.pageSize}
          total={data.total}
        />
      ) : null}
    </div>
  );
}
