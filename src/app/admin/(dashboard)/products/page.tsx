import Image from "next/image";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { db } from "@/lib/db";
import { products } from "@/lib/db/schema";
import { CATEGORIES } from "@/lib/products";
import { formatINR } from "@/lib/format";
import type { CategoryId } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AdminProductsPage() {
  const rows = await db.select().from(products).orderBy(asc(products.id));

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
    </div>
  );
}
