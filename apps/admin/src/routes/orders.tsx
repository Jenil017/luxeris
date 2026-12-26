import { useSearchParams } from "react-router";
import { useMutation } from "@tanstack/react-query";
import { api } from "@lux/ui/api";
import { formatINR } from "@lux/core/format";
import { ALL_STATUSES, STATUS_LABEL, orderNumber } from "@lux/core/orders";
import { ColumnPicker, useColumnPicker } from "../components/ui/column-picker";
import { ListView, type Column } from "../components/ui/data-table";
import { Button } from "../components/ui/button";
import { DownloadIcon, ReceiptIcon } from "../components/ui/icons";
import { ItemSummary, PageHeader, Skeleton } from "../components/ui/page";
import { METHOD_LABEL, PAYMENT_LABEL, PaymentBadge, StatusBadge } from "../components/ui/status-badge";
import { toast } from "../components/ui/toast";
import { Toolbar } from "../components/ui/toolbar";
import { dateTime, isoDay, shortDate } from "../lib";
import type { OrderExport, OrderRow } from "../types";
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
  { key: "products", header: "Products", thClassName: "w-[26%]", cell: (o) => <ItemSummary name={o.firstItemName} image={o.firstItemImage} lines={o.lineCount} /> },
  { key: "city", header: "City", cell: (o) => o.city || "—" },
  { key: "status", header: "Status", card: "aside", cell: (o) => <StatusBadge status={o.status} /> },
  { key: "payment", header: "Payment", cell: (o) => (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-muted">{METHOD_LABEL[o.paymentMethod] ?? o.paymentMethod}</span>
        <PaymentBadge status={o.paymentStatus} method={o.paymentMethod} />
      </span>
    ) },
  { key: "items", header: "Units", numeric: true, defaultHidden: true, cell: (o) => o.itemCount },
  { key: "total", header: "Total", numeric: true, card: "aside", cell: (o) => <span className="font-medium">{formatINR(o.total)}</span> },
];

type ExportRow = OrderExport["rows"][number];

// Column order is what an accountant reads left to right; amounts in whole rupees.
const CSV_COLUMNS: [string, (o: ExportRow) => string | number | null][] = [
  ["Order", (o) => orderNumber(o.id)],
  ["Placed", (o) => dateTime(o.createdAt)],
  ["Status", (o) => STATUS_LABEL[o.status] ?? o.status],
  ["Method", (o) => METHOD_LABEL[o.paymentMethod] ?? o.paymentMethod],
  ["Payment", (o) => PAYMENT_LABEL[o.paymentStatus] ?? o.paymentStatus],
  ["Customer", (o) => o.customerName],
  ["Email", (o) => o.email],
  ["Phone", (o) => o.phone],
  ["Address", (o) => o.address],
  ["City", (o) => o.city],
  ["State", (o) => o.state],
  ["Pincode", (o) => o.pincode],
  ["Items", (o) => o.items],
  ["Subtotal", (o) => o.subtotal],
  ["Discount", (o) => o.discount],
  ["Coupon", (o) => o.couponCode],
  ["Shipping", (o) => o.shipping],
  ["Total", (o) => o.total],
  ["Courier", (o) => o.courier],
  ["Tracking", (o) => o.trackingNumber],
  ["Payment ID", (o) => o.gatewayPaymentId],
];

/** Quote every cell; neutralise a leading = + - @ so a customer-typed name can't run as a spreadsheet formula. */
function csvCell(v: string | number | null): string {
  const s = v == null ? "" : String(v);
  const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function ExportButton() {
  const [params] = useSearchParams();
  const exportCsv = useMutation({
    mutationFn: () => {
      const q = new URLSearchParams([...params.entries()].filter(([k, v]) => v && k !== "cursor"));
      return api<OrderExport>(`/admin/orders/export?${q}`);
    },
    onSuccess: ({ rows, truncated }) => {
      if (!rows.length) return toast("No orders match these filters, so there's nothing to export.");
      const csv = [CSV_COLUMNS.map(([h]) => csvCell(h)), ...rows.map((o) => CSV_COLUMNS.map(([, get]) => csvCell(get(o))))]
        .map((r) => r.join(","))
        .join("\r\n");
      // BOM so Excel reads names and addresses as UTF-8.
      const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `orders-${isoDay(new Date())}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast(truncated ? `Exported the newest ${rows.length.toLocaleString("en-IN")} orders. Narrow the dates to export the rest.` : `Exported ${rows.length.toLocaleString("en-IN")} orders.`);
    },
  });
  return (
    <Button onClick={() => exportCsv.mutate()} loading={exportCsv.isPending}>
      <DownloadIcon size={16} /> Export CSV
    </Button>
  );
}

export default function Orders() {
  const filters = useFilters(FILTERS);
  const list = useInfiniteList<OrderRow>("orders");
  const picker = useColumnPicker("lux-admin-columns-orders", COLUMNS);

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle={list.isPending ? <Skeleton className="h-4 w-24" /> : list.total != null ? `${list.total.toLocaleString("en-IN")} ${filters.isFiltered ? "matching" : "in total"}` : null}
        actions={list.total ? <ExportButton /> : null}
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
