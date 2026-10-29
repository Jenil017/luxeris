import { formatINR } from "@lux/core/format";
import { ColumnPicker, useColumnPicker } from "../components/ui/column-picker";
import { ListView, type Column } from "../components/ui/data-table";
import { UsersIcon } from "../components/ui/icons";
import { PageHeader, Skeleton } from "../components/ui/page";
import { Toolbar } from "../components/ui/toolbar";
import { shortDate } from "../lib";
import type { CustomerRow } from "../types";
import { useFilters, useInfiniteList, type FilterDef } from "../use-list";

const FILTERS: FilterDef[] = [
  { kind: "date", label: "Joined", from: "from", to: "to" },
  { kind: "select", key: "orders", label: "Orders", anyLabel: "With or without orders", options: [{ value: "yes", label: "Has ordered" }, { value: "no", label: "Never ordered" }] },
];

const COLUMNS: Column<CustomerRow>[] = [
  { key: "name", header: "Customer", pinned: true, card: "title", cell: (c) => c.name },
  { key: "email", header: "Email", card: "sub", cell: (c) => <span className="break-all text-muted">{c.email}</span> },
  { key: "phone", header: "Phone", cell: (c) => <span className="tabular-nums">{c.phone || "—"}</span> },
  { key: "joined", header: "Joined", cell: (c) => shortDate(c.createdAt) },
  { key: "orders", header: "Orders", numeric: true, cell: (c) => c.orderCount },
  { key: "spent", header: "Paid total", numeric: true, card: "aside", cell: (c) => (c.spent ? formatINR(c.spent) : "—") },
];

// No customer detail page yet: a row opens that customer's orders.
const ordersOf = (c: CustomerRow) => `/orders?q=${encodeURIComponent(c.email)}`;

export default function Customers() {
  const filters = useFilters(FILTERS);
  const list = useInfiniteList<CustomerRow>("customers");
  const picker = useColumnPicker("lux-admin-columns-customers", COLUMNS);

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle={
          list.isPending ? (
            <Skeleton className="h-4 w-48" />
          ) : list.total != null ? (
            `${list.total.toLocaleString("en-IN")} ${filters.isFiltered ? "matching" : "registered"} · open one to see their orders`
          ) : null
        }
      />
      <Toolbar filters={filters} searchLabel="Search customers" searchPlaceholder="e.g. Priya or 98765" picker={<ColumnPicker picker={picker} />} />
      <ListView
        list={list}
        columns={picker.visible}
        rowKey={(c) => c.id}
        rowHref={ordersOf}
        noun="customers"
        filtered={filters.isFiltered}
        onClear={filters.clear}
        empty={{
          icon: <UsersIcon />,
          title: "No customer accounts yet",
          description: "Customers appear here when they create an account on the store. Guest checkouts show up under Orders only.",
        }}
      />
    </>
  );
}
