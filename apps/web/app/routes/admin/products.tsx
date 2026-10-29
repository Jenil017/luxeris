import { Link } from "react-router";
import type { Route } from "./+types/products";
import { pageMeta } from "~/lib/meta";
import { formatINR } from "@lux/core/format";
import { CATEGORIES } from "@lux/core/products";
import type { CategoryId } from "@lux/core/types";
import { AdminSearch, AdminPager } from "~/components/admin/table-toolbar";
import { useAdminList } from "~/lib/use-admin-list";

export const meta: Route.MetaFunction = () =>
  pageMeta({ title: "Products · Admin", noindex: true });

interface ProductRow {
  id: number;
  slug: string;
  name: string;
  category: string;
  price: number;
  mrp: number;
  stock: number;
  image: string | null;
  active: boolean;
  featured: boolean;
}

interface ProductsPage {
  total: number;
  page: number;
  pageSize: number;
  rows: ProductRow[];
}

export default function AdminProductsPage() {
  const { q, data, error } = useAdminList<ProductsPage>("/admin/products", "Failed to load products.");

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-4xl">Products</h1>
        <Link
          to="/admin/products/new"
          className="rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
        >
          + New product
        </Link>
      </div>

      <div className="mt-6">
        <AdminSearch q={q} placeholder="Search products by name or slug…" />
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
        <p className="mt-10 text-muted">No products match your search.</p>
      ) : (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line text-left text-muted">
                <th className="py-3 pr-4 font-medium">Product</th>
                <th className="py-3 pr-4 font-medium">Category</th>
                <th className="py-3 pr-4 font-medium">Price</th>
                <th className="py-3 pr-4 font-medium">Stock</th>
                <th className="py-3 pr-4 font-medium">Status</th>
                <th className="py-3 pr-4 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((p) => (
                <tr key={p.id} className="border-b border-line">
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-3">
                      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-cream-dark">
                        {p.image ? (
                          <img
                            src={p.image}
                            alt={p.name}
                            className="absolute inset-0 h-full w-full object-cover"
                          />
                        ) : null}
                      </div>
                      <span className="font-medium">{p.name}</span>
                    </div>
                  </td>
                  <td className="py-3 pr-4 text-muted">
                    {CATEGORIES[p.category as CategoryId]?.name ?? p.category}
                  </td>
                  <td className="py-3 pr-4">{formatINR(p.price)}</td>
                  <td className="py-3 pr-4">
                    <span className={p.stock < 10 ? "text-berry" : ""}>{p.stock}</span>
                  </td>
                  <td className="py-3 pr-4">
                    {p.active ? (
                      <span className="text-leaf">Active</span>
                    ) : (
                      <span className="text-muted">Hidden</span>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    <Link to={`/admin/products/${p.id}`} className="text-primary hover:underline">
                      Edit
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data ? (
        <AdminPager
          basePath="/admin/products"
          q={q}
          page={data.page}
          pageSize={data.pageSize}
          total={data.total}
        />
      ) : null}
    </div>
  );
}
