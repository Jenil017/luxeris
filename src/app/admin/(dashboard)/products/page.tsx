import Image from "next/image";
import Link from "next/link";
import { asc, ilike, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { products } from "@/lib/db/schema";
import { CATEGORIES } from "@/lib/products";
import { formatINR } from "@/lib/format";
import type { CategoryId } from "@/lib/types";
import { AdminSearch, AdminPager } from "@/components/admin/table-toolbar";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const page = Math.max(1, Number(sp.page) || 1);
  const where = q
    ? or(ilike(products.name, `%${q}%`), ilike(products.slug, `%${q}%`))
    : undefined;

  const total = await db.$count(products, where);
  const rows = await db
    .select()
    .from(products)
    .where(where)
    .orderBy(asc(products.id))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-4xl">Products</h1>
        <Link
          href="/admin/products/new"
          className="rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
        >
          + New product
        </Link>
      </div>

      <div className="mt-6">
        <AdminSearch q={q} placeholder="Search products by name or slug…" />
      </div>

      {rows.length === 0 ? (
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
            {rows.map((p) => (
              <tr key={p.id} className="border-b border-line">
                <td className="py-3 pr-4">
                  <div className="flex items-center gap-3">
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-cream-dark">
                      {p.image ? (
                        <Image src={p.image} alt={p.name} fill sizes="48px" className="object-cover" />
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
                  <Link href={`/admin/products/${p.id}`} className="text-primary hover:underline">
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}

      <AdminPager
        basePath="/admin/products"
        q={q}
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
      />
    </div>
  );
}
