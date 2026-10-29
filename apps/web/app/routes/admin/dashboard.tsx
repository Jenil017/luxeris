import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/dashboard";
import { api, ApiError } from "~/lib/api";
import { pageMeta } from "~/lib/meta";
import { formatINR } from "@lux/core/format";
import { orderNumber } from "@lux/core/orders";

export const meta: Route.MetaFunction = () =>
  pageMeta({ title: "Admin", noindex: true });

interface StatsResponse {
  counts: { products: number; orders: number; customers: number; revenue: number };
  lowStock: Array<{ id: number; name: string; stock: number }>;
  recent: Array<{
    id: number;
    customerName: string;
    total: number;
    status: string;
    createdAt: string;
  }>;
}

export default function AdminDashboard() {
  const [data, setData] = useState<StatsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<StatsResponse>("/admin/stats").then(setData).catch((err: unknown) => {
      setError(err instanceof ApiError ? err.message : "Failed to load dashboard.");
    });
  }, []);

  if (error) {
    return <p className="mt-10 text-sm text-berry">{error}</p>;
  }

  const stats = data
    ? [
        { label: "Paid revenue", value: formatINR(data.counts.revenue) },
        { label: "Orders", value: String(data.counts.orders) },
        { label: "Products", value: String(data.counts.products) },
        { label: "Customers", value: String(data.counts.customers) },
      ]
    : null;

  return (
    <div>
      <h1 className="font-display text-4xl">Dashboard</h1>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats
          ? stats.map((s) => (
              <div key={s.label} className="rounded-card border border-line bg-cream-dark p-5">
                <p className="text-sm text-muted">{s.label}</p>
                <p className="mt-1 font-display text-3xl">{s.value}</p>
              </div>
            ))
          : Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="h-24 animate-pulse rounded-card bg-cream-dark" />
            ))}
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <section>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl">Recent orders</h2>
            <Link to="/admin/orders" className="text-sm text-primary hover:underline">
              All orders
            </Link>
          </div>
          {!data ? (
            <div className="mt-4 space-y-3">
              {Array.from({ length: 3 }, (_, i) => (
                <div key={i} className="h-10 animate-pulse rounded bg-cream-dark" />
              ))}
            </div>
          ) : data.recent.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No orders yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {data.recent.map((o) => (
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
            <Link to="/admin/products" className="text-sm text-primary hover:underline">
              All products
            </Link>
          </div>
          {!data ? (
            <div className="mt-4 space-y-3">
              {Array.from({ length: 3 }, (_, i) => (
                <div key={i} className="h-10 animate-pulse rounded bg-cream-dark" />
              ))}
            </div>
          ) : data.lowStock.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Everything well stocked.</p>
          ) : (
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {data.lowStock.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-3 text-sm">
                  <Link to={`/admin/products/${p.id}`} className="hover:text-primary">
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
