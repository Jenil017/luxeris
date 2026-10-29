import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@lux/ui/api";
import { PlusIcon } from "@lux/ui/icons";
import { formatINR } from "@lux/core/format";
import { CATEGORIES } from "@lux/core/products";
import type { CategoryId } from "@lux/core/types";
import { Button, ButtonLink } from "../components/ui/button";
import { ColumnPicker, useColumnPicker } from "../components/ui/column-picker";
import { ConfirmDialog } from "../components/ui/confirm-dialog";
import { ListView, type Column } from "../components/ui/data-table";
import { BoxIcon, ImageIcon } from "../components/ui/icons";
import { PageHeader, Skeleton } from "../components/ui/page";
import { ProductState } from "../components/ui/status-badge";
import { toast } from "../components/ui/toast";
import { Toolbar } from "../components/ui/toolbar";
import { cx, mediaUrl, qk, shortDate } from "../lib";
import type { ProductRow } from "../types";
import { useFilters, useInfiniteList, type FilterDef } from "../use-list";

const LOW_STOCK = 10; // mirrors the API's threshold

const FILTERS: FilterDef[] = [
  { kind: "multi", key: "category", label: "Category", options: Object.values(CATEGORIES).map((c) => ({ value: c.id, label: c.name })) },
  {
    kind: "select",
    key: "state",
    label: "Visibility",
    anyLabel: "Active + inactive",
    options: [
      { value: "active", label: "Active only" },
      { value: "inactive", label: "Inactive only" },
      { value: "deleted", label: "Deleted" },
    ],
  },
  {
    kind: "select",
    key: "stock",
    label: "Stock",
    anyLabel: "Any stock",
    options: [
      { value: "in", label: `In stock (${LOW_STOCK}+)` },
      { value: "low", label: `Low (1–${LOW_STOCK - 1})` },
      { value: "out", label: "Out of stock" },
    ],
  },
  { kind: "select", key: "featured", label: "Featured", anyLabel: "Featured or not", options: [{ value: "yes", label: "Featured" }, { value: "no", label: "Not featured" }] },
  { kind: "amount", label: "Price", min: "min", max: "max" },
];

function Stock({ n }: { n: number }) {
  if (n <= 0) return <span className="font-medium text-berry">Out</span>;
  return <span className={cx(n < LOW_STOCK && "font-medium text-berry")}>{n < LOW_STOCK ? `${n} · Low` : n}</span>;
}

const COLUMNS: Column<ProductRow>[] = [
  {
    key: "product",
    header: "Product",
    pinned: true,
    card: "title",
    thClassName: "w-[32%]",
    cell: (p) => (
      <span className="flex min-w-0 items-center gap-3">
        <span className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-cream-dark text-muted">
          {p.image ? <img src={mediaUrl(p.image)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" /> : <ImageIcon size={16} />}
        </span>
        <span className="min-w-0">
          <span className="block truncate">{p.name}</span>
          <span className="block truncate font-mono text-xs font-normal text-muted">{p.slug}</span>
        </span>
      </span>
    ),
  },
  { key: "category", header: "Category", cell: (p) => CATEGORIES[p.category as CategoryId]?.name ?? p.category },
  { key: "price", header: "Price", numeric: true, cell: (p) => formatINR(p.price) },
  { key: "mrp", header: "MRP", numeric: true, defaultHidden: true, cell: (p) => <span className="text-muted">{formatINR(p.mrp)}</span> },
  { key: "stock", header: "Stock", numeric: true, cell: (p) => <Stock n={p.stock} /> },
  { key: "state", header: "Status", card: "aside", cell: (p) => <ProductState active={p.active} deleted={!!p.deletedAt} /> },
  { key: "featured", header: "Featured", card: "none", cell: (p) => (p.featured ? "Yes" : <span className="text-muted">No</span>) },
  { key: "updated", header: "Updated", defaultHidden: true, card: "none", cell: (p) => <span className="text-muted">{shortDate(p.updatedAt)}</span> },
];

export default function Products() {
  const filters = useFilters(FILTERS);
  const list = useInfiniteList<ProductRow>("products");
  const picker = useColumnPicker("lux-admin-columns-products", COLUMNS);
  const queryClient = useQueryClient();
  const [restoring, setRestoring] = useState<ProductRow | null>(null);
  const showingDeleted = filters.get("state") === "deleted";

  const restore = useMutation({
    mutationFn: (p: ProductRow) => api(`/admin/products/${p.id}/restore`, { method: "POST" }),
    onSuccess: async (_d, p) => {
      toast(`“${p.name}” restored. It's inactive until you switch it on.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.lists("products") }),
        queryClient.invalidateQueries({ queryKey: qk.product(String(p.id)) }),
      ]);
    },
    onSettled: () => setRestoring(null),
  });

  const columns: Column<ProductRow>[] = showingDeleted
    ? [
        ...picker.visible,
        {
          key: "restore",
          header: "",
          pinned: true,
          card: "action",
          cell: (p) => (
            <Button size="sm" onClick={() => setRestoring(p)}>
              Restore
            </Button>
          ),
        },
      ]
    : picker.visible;

  return (
    <>
      <PageHeader
        title="Products"
        subtitle={list.isPending ? <Skeleton className="h-4 w-24" /> : list.total != null ? `${list.total.toLocaleString("en-IN")} ${showingDeleted ? "deleted" : filters.isFiltered ? "matching" : "in the catalogue"}` : null}
        actions={
          <ButtonLink to="/products/new" variant="primary">
            <PlusIcon size={18} />
            New product
          </ButtonLink>
        }
      />
      <Toolbar filters={filters} searchLabel="Search products" searchPlaceholder="e.g. night cream or rosemary-oil" picker={<ColumnPicker picker={picker} />} />
      <ListView
        list={list}
        columns={columns}
        rowKey={(p) => p.id}
        rowHref={(p) => `/products/${p.id}`}
        noun="products"
        filtered={filters.isFiltered}
        onClear={filters.clear}
        empty={{
          icon: <BoxIcon />,
          title: "No products yet",
          description: "Add your first product — it goes live in the store as soon as it's active.",
          action: (
            <ButtonLink to="/products/new" variant="primary">
              New product
            </ButtonLink>
          ),
        }}
      />
      <ConfirmDialog
        open={restoring !== null}
        title={`Restore “${restoring?.name ?? ""}”?`}
        description="It comes back inactive, so it won't appear in the store until you switch it on in its settings."
        confirmLabel="Restore product"
        busy={restore.isPending}
        onCancel={() => setRestoring(null)}
        onConfirm={() => restoring && restore.mutate(restoring)}
      />
    </>
  );
}
