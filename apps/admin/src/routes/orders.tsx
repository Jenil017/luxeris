import { formatINR } from "@lux/core/format";
import { ALL_STATUSES, STATUS_LABEL, orderNumber } from "@lux/core/orders";
import { ColumnPicker, useColumnPicker } from "../components/ui/column-picker";
import { ListView, type Column } from "../components/ui/data-table";
import { ReceiptIcon } from "../components/ui/icons";
import { PageHeader, Skeleton } from "../components/ui/page";
import { METHOD_LABEL, PAYMENT_LABEL, PaymentBadge, StatusBadge } from "../components/ui/status-badge";
import { Toolbar } from "../components/ui/toolbar";
import { shortDate } from "../lib";
import type { OrderRow } from "../types";
import { useFilters, useInfiniteList, type FilterDef } from "../use-list";

const FILTERS: FilterDef[] = [
  { kind: "multi", key: "status", label: "Status", options: ALL_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] ?? s })) },
  { kind: "multi", key: "payment", label: "Payment", options: Object.entries(PAYMENT_LABEL).map(([value, label]) => ({ value, label })) },
  { kind: "multi", key: "method", label: "Method", options: [{ value: "cod", label: "Cash on delivery" }, { value: "cashfree", label: "Online (Cashfree)" }] },
  { kind: "date", label: "Placed", from: "from", to: "to" },
  { kind: "amount", label: "Total", min: "min", max: "max" },
];

const COLUMNS: Column<OrderRow>[] = [
  { key: "order", header: "Order", pinned: true, card: "title", cell: (o) => <span className="font-mono">#{orderNumber(o.id)}</span> },
  { key: "placed", header: "Placed", card: "sub", cell: (o) => shortDate(o.createdAt) },
  { key: "customer", header: "Customer", card: "sub", cell: (o) => o.customerName },
  { key: "email", header: "Email", card: "none", defaultHidden: true, cell: (o) => <span className="text-muted">{o.email}</span> },
  { key: "phone", header: "Phone", card: "none", defaultHidden: true, cell: (o) => <span className="tabular-nums">{o.phone}</span> },
  { key: "city", header: "City", cell: (o) => o.city || "—" },
  { key: "status", header: "Status", card: "aside", cell: (o) => <StatusBadge status={o.status} /> },
  { key: "payment", header: "Payment", cell: (o) => (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-muted">{METHOD_LABEL[o.paymentMethod] ?? o.paymentMethod}</span>
        <PaymentBadge status={o.paymentStatus} />
      </span>
    ) },
  { key: "items", header: "Items", numeric: true, cell: (o) => o.itemCount },
  { key: "total", header: "Total", numeric: true, card: "aside", cell: (o) => <span className="font-medium">{formatINR(o.total)}</span> },
];

export default function Orders() {
  const filters = useFilters(FILTERS);
  const list = useInfiniteList<OrderRow>("orders");
  const picker = useColumnPicker("lux-admin-columns-orders", COLUMNS);

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle={list.isPending ? <Skeleton className="h-4 w-24" /> : list.total != null ? `${list.total.toLocaleString("en-IN")} ${filters.isFiltered ? "matching" : "in total"}` : null}
      />
      <Toolbar
        filters={filters}
        searchLabel="Search orders"
        searchPlaceholder="e.g. #1024 or Priya"
        picker={<ColumnPicker picker={picker} />}
      />
      <ListView
        list={list}
        columns={picker.visible}
        rowKey={(o) => o.id}
        rowHref={(o) => `/orders/${o.id}`}
        noun="orders"
        filtered={filters.isFiltered}
        onClear={filters.clear}
        empty={{
          icon: <ReceiptIcon />,
          title: "No orders yet",
          description: "Orders appear here the moment a customer checks out on the store. Share the store link to get the first one.",
        }}
      />
    </>
  );
}
