import { Link } from "react-router";
import type { Route } from "./+types/orders";
import { pageMeta } from "~/lib/meta";
import { formatINR } from "@lux/core/format";
import { orderNumber, STATUS_LABEL } from "@lux/core/orders";
import { AdminSearch, AdminPager } from "~/components/admin/table-toolbar";
import { useAdminList } from "~/lib/use-admin-list";

export const meta: Route.MetaFunction = () =>
  pageMeta({ title: "Orders · Admin", noindex: true });

interface OrderRow {
  id: number;
  customerName: string;
  email: string;
  phone: string | null;
  total: number;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  createdAt: string;
  itemCount: number;
}

interface OrdersPage {
  total: number;
  page: number;
  pageSize: number;
  rows: OrderRow[];
}

export default function AdminOrdersPage() {
  const { q, data, error } = useAdminList<OrdersPage>("/admin/orders", "Failed to load orders.");

  return (
    <div>
      <h1 className="font-display text-4xl">Orders</h1>
      {data ? (
        <p className="mt-2 text-sm text-muted">{data.total} orders</p>
      ) : (
        <div className="mt-2 h-4 w-24 animate-pulse rounded bg-cream-dark" />
      )}

      <div className="mt-6">
        <AdminSearch q={q} placeholder="Search by customer name, email or phone…" />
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
              {data.rows.map((o) => (
                <tr key={o.id} className="border-b border-line hover:bg-cream-dark/40">
                  <td className="py-3 pr-4">
                    <Link
                      to={`/admin/orders/${o.id}`}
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
                  <td className="py-3 pr-4 text-muted">{o.itemCount}</td>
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

      {data ? (
        <AdminPager
          basePath="/admin/orders"
          q={q}
          page={data.page}
          pageSize={data.pageSize}
          total={data.total}
        />
      ) : null}
    </div>
  );
}
