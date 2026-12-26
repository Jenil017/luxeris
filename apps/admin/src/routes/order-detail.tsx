import { useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@lux/ui/api";
import OrderTracker from "@lux/ui/order-tracker";
import { formatINR, normalizeIndianPhone } from "@lux/core/format";
import { STATUS_LABEL, nextStatuses, orderNumber } from "@lux/core/orders";
import { Button, buttonClass } from "../components/ui/button";
import { ConfirmDialog } from "../components/ui/confirm-dialog";
import { controlClass, Field } from "../components/ui/field";
import { ChatIcon, PhoneIcon, PrinterIcon } from "../components/ui/icons";
import { DetailRows, ErrorState, isNotFound, NotFound, PageHeader, Panel, Skeleton, Thumb } from "../components/ui/page";
import { METHOD_LABEL, PaymentBadge, StatusBadge } from "../components/ui/status-badge";
import { toast } from "../components/ui/toast";
import { dateTime, qk, shortDate } from "../lib";

// Not @lux/core/site: it reads process.env, which only the web build defines.
const STORE_NAME = "Luxeris";
import type { CourierQuote, OrderDetail as Detail } from "../types";

const BACK = { to: "/orders", label: "Orders" };

function DetailSkeleton() {
  return (
    <div aria-hidden="true">
      <Skeleton className="mb-3 h-4 w-16" />
      <Skeleton className="h-8 w-56" />
      <Skeleton className="mt-2 h-4 w-40" />
      <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-4">
          <Skeleton className="h-56 rounded-xl" />
          <Skeleton className="h-40 rounded-xl" />
        </div>
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}

function StatusForm({ detail }: { detail: Detail }) {
  const o = detail.order;
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState<FormData | null>(null);

  const update = useMutation({
    mutationFn: (body: FormData) => api(`/admin/orders/${o.id}/status`, { method: "POST", body }),
    onSuccess: async (_d, body) => {
      const s = String(body.get("status"));
      toast(s === o.status ? `Delivery details saved for order #${orderNumber(o.id)}.` : `Order #${orderNumber(o.id)} marked ${STATUS_LABEL[s] ?? "updated"}.`);
      formRef.current?.reset();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.order(String(o.id)) }),
        queryClient.invalidateQueries({ queryKey: qk.lists("orders") }),
        queryClient.invalidateQueries({ queryKey: qk.stats }),
      ]);
    },
    onSettled: () => setPending(null),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = new FormData(e.currentTarget);
    // Courier / tracking edits keep the status and need no confirmation.
    if (String(body.get("status")) === o.status) update.mutate(body);
    else setPending(body);
  }

  if (o.status === "cancelled") {
    return (
      <Panel title="Status">
        <p className="p-4 text-sm text-muted sm:p-5">This order is cancelled. Cancelled orders can't change status.</p>
      </Panel>
    );
  }

  const next = pending ? String(pending.get("status")) : "";
  const paid = o.paymentStatus === "paid";
  return (
    <Panel title="Update status">
      {/* key: a refetched order resets the defaults to the saved values */}
      <form key={`${o.status}-${o.courier}-${o.trackingNumber}`} ref={formRef} onSubmit={onSubmit} className="p-4 sm:p-5">
        <Field label="Status" required hint={o.status === "delivered" ? "Delivered is final; you can still fix the courier or tracking number." : "Orders move forward only. Cancel is allowed until delivery."}>
          {(p) => (
            <select {...p} name="status" defaultValue={o.status} className={controlClass}>
              {[o.status, ...nextStatuses(o.status)].map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s] ?? s}
                  {s === o.status ? " (current)" : ""}
                </option>
              ))}
            </select>
          )}
        </Field>
        <div className="grid gap-x-3 sm:grid-cols-2 lg:grid-cols-1">
          <Field label="Courier" hint="Shown to the customer when tracking">
            {(p) => <input {...p} name="courier" defaultValue={o.courier ?? ""} maxLength={120} placeholder="e.g. Delhivery" className={controlClass} />}
          </Field>
          <Field label="Tracking number">
            {(p) => (
              <input {...p} name="trackingNumber" defaultValue={o.trackingNumber ?? ""} maxLength={120} placeholder="e.g. 1490811234567" className={controlClass} />
            )}
          </Field>
        </div>
        <Field label="Note" hint="Added to the timeline the customer sees">
          {(p) => <input {...p} name="note" maxLength={500} placeholder="e.g. Packed with a gift note" className={controlClass} />}
        </Field>
        <Button type="submit" variant="primary" className="w-full" loading={update.isPending}>
          Save
        </Button>
      </form>

      <ConfirmDialog
        open={pending !== null}
        title={`Mark order #${orderNumber(o.id)} as ${STATUS_LABEL[next] ?? next}?`}
        description={
          next === "cancelled"
            ? `Its items go back into stock and the customer sees it as cancelled. This can't be undone.${
                paid
                  ? ` Then refund ${formatINR(o.total)} ${o.paymentMethod === "cashfree" ? "from the Cashfree dashboard" : "to the customer"} and mark it refunded here.`
                  : ""
              }`
            : "This adds a step to the timeline the customer sees on their tracking page. Orders can't move back a step."
        }
        confirmLabel={next === "cancelled" ? "Cancel order" : "Update status"}
        tone={next === "cancelled" ? "danger" : "primary"}
        busy={update.isPending}
        onCancel={() => setPending(null)}
        onConfirm={() => pending && update.mutate(pending)}
      />
    </Panel>
  );
}

/** COD only: record the cash once it's collected (or undo a mistaken mark). */
function PaymentPanel({ detail }: { detail: Detail }) {
  const o = detail.order;
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  // Online refunds go through the Cashfree API unless the admin already refunded in the dashboard.
  const [manual, setManual] = useState(false);
  const cancelled = o.status === "cancelled";
  const refundDue = cancelled && o.paymentStatus === "paid";
  const viaCashfree = refundDue && o.paymentMethod === "cashfree" && !manual;
  // Cash can be marked received (or the mark undone) only on a live COD order.
  const codToggle = o.paymentMethod === "cod" && !cancelled;
  const next = refundDue ? "refunded" : o.paymentStatus === "paid" ? "pending" : "paid";
  const n = orderNumber(o.id);
  const copy = {
    refunded: {
      toast: `Refund recorded for order #${n}.`,
      title: `Record the refund for order #${n}?`,
      description: `Confirm you've refunded ${formatINR(o.total)}${o.paymentMethod === "cashfree" ? " in the Cashfree dashboard" : " to the customer"}. This only records it here; no money moves.`,
      label: "Mark refunded",
    },
    paid: {
      toast: `Cash received for order #${n}.`,
      title: `Cash received for order #${n}?`,
      description: `Confirm you've collected ${formatINR(o.total)} for this order. It will count toward revenue and leave the "COD to collect" list.`,
      label: "Mark cash received",
    },
    pending: {
      toast: `Order #${n} marked unpaid.`,
      title: `Mark order #${n} unpaid?`,
      description: 'Use this only to correct a mistake. The order goes back to the "COD to collect" list.',
      label: "Mark as unpaid",
    },
  }[next];
  if (viaCashfree) {
    copy.toast = `Refund of ${formatINR(o.total)} sent to Cashfree for order #${n}.`;
    copy.title = `Refund ${formatINR(o.total)} for order #${n}?`;
    copy.description = "Cashfree returns the full amount to the customer's original payment method. Money moves and this can't be undone.";
    copy.label = "Refund via Cashfree";
  }

  const update = useMutation({
    mutationFn: () => {
      if (viaCashfree) return api(`/admin/orders/${o.id}/refund`, { method: "POST" });
      const body = new FormData();
      body.set("paymentStatus", next);
      return api(`/admin/orders/${o.id}/payment`, { method: "POST", body });
    },
    onSuccess: async () => {
      toast(copy.toast);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.order(String(o.id)) }),
        queryClient.invalidateQueries({ queryKey: qk.lists("orders") }),
        queryClient.invalidateQueries({ queryKey: qk.stats }),
      ]);
    },
    onSettled: () => {
      setConfirming(false);
      setManual(false);
    },
  });

  return (
    <Panel title="Payment">
      <DetailRows
        className="p-4 sm:grid-cols-2 sm:p-5"
        rows={[
          { label: "Method", value: METHOD_LABEL[o.paymentMethod] ?? o.paymentMethod },
          { label: "Status", value: <PaymentBadge status={o.paymentStatus} method={o.paymentMethod} /> },
          { label: "Payment ID", value: o.gatewayPaymentId ? <span className="font-mono text-xs break-all">{o.gatewayPaymentId}</span> : null, wide: true },
        ]}
      />
      {refundDue || codToggle ? (
        <div className="border-t border-line p-4 sm:p-5">
          {refundDue ? (
            <p role="status" className="mb-3 rounded-lg bg-berry/10 px-3 py-2 text-sm text-berry">
              Refund due: {formatINR(o.total)}. {o.paymentMethod === "cashfree" ? "Refund it through Cashfree below." : "Return it to the customer, then record it."}
            </p>
          ) : null}
          <Button
            variant={next === "pending" ? "secondary" : "primary"}
            className="w-full"
            loading={update.isPending}
            onClick={() => setConfirming(true)}
          >
            {copy.label}
          </Button>
          {refundDue && o.paymentMethod === "cashfree" ? (
            <button
              type="button"
              className="mt-2 min-h-11 w-full text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
              onClick={() => {
                setManual(true);
                setConfirming(true);
              }}
            >
              Already refunded in the Cashfree dashboard? Record it
            </button>
          ) : null}
        </div>
      ) : null}
      <ConfirmDialog
        open={confirming}
        title={copy.title}
        description={copy.description}
        confirmLabel={copy.label}
        tone={next === "pending" ? "danger" : "primary"}
        busy={update.isPending}
        onCancel={() => {
          setConfirming(false);
          setManual(false);
        }}
        onConfirm={() => update.mutate()}
      />
    </Panel>
  );
}

const BOOKABLE = ["confirmed", "packed"];

/** Courier booking through Shiprocket: compare rates, book (pays from the wallet), label, cancel before pickup. */
function ShipmentPanel({ detail }: { detail: Detail }) {
  const o = detail.order;
  const queryClient = useQueryClient();
  const booked = !!(o.shipmentId && o.trackingNumber);
  const [open, setOpen] = useState(false);
  const [grams, setGrams] = useState<number | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<"book" | "cancel" | null>(null);

  const quote = useQuery({
    queryKey: [...qk.order(String(o.id)), "quote", grams],
    queryFn: () => api<{ weightGrams: number; couriers: CourierQuote[] }>(`/admin/orders/${o.id}/shipment/quote${grams ? `?weight=${grams}` : ""}`),
    enabled: open && !booked,
    retry: false,
    staleTime: 60_000,
  });
  const couriers = quote.data?.couriers ?? [];
  const chosen = couriers.find((c) => c.courierId === pick) ?? couriers[0];
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.order(String(o.id)) }),
      queryClient.invalidateQueries({ queryKey: qk.lists("orders") }),
      queryClient.invalidateQueries({ queryKey: qk.stats }),
    ]);
  const book = useMutation({
    mutationFn: () =>
      api<{ awb: string; warning: string | null }>(`/admin/orders/${o.id}/shipment`, {
        method: "POST",
        body: { courierId: chosen?.courierId, weightGrams: quote.data?.weightGrams },
      }),
    onSuccess: async (r) => {
      toast(r.warning ?? `Courier booked. AWB ${r.awb}.`);
      setOpen(false);
      await refresh();
    },
    onSettled: () => setConfirm(null),
  });
  const pickup = useMutation({
    mutationFn: () => api(`/admin/orders/${o.id}/shipment/pickup`, { method: "POST" }),
    onSuccess: async () => {
      toast("Pickup scheduled and label ready.");
      await refresh();
    },
  });
  const cancel = useMutation({
    mutationFn: () => api(`/admin/orders/${o.id}/shipment/cancel`, { method: "POST" }),
    onSuccess: async () => {
      toast("Courier booking cancelled. You can book again.");
      await refresh();
    },
    onSettled: () => setConfirm(null),
  });

  if (!booked && !BOOKABLE.includes(o.status)) return null;

  return (
    <Panel title="Courier">
      {booked ? (
        <>
          <DetailRows
            className="p-4 sm:grid-cols-2 sm:p-5"
            rows={[
              { label: "Courier", value: o.courier },
              { label: "AWB", value: <span className="font-mono text-xs break-all">{o.trackingNumber}</span> },
              { label: "Pickup", value: o.pickupAt ? dateTime(o.pickupAt.replace(" ", "T") + "+05:30") : "Not scheduled yet" },
              { label: "Courier status", value: o.shipmentStatus },
            ]}
          />
          <div className="flex flex-col gap-2 border-t border-line p-4 sm:p-5">
            {o.labelUrl ? (
              <a href={o.labelUrl} target="_blank" rel="noreferrer" className={buttonClass("primary")}>
                <PrinterIcon /> Shipping label
              </a>
            ) : (
              <Button variant="primary" loading={pickup.isPending} onClick={() => pickup.mutate()}>
                Retry pickup &amp; label
              </Button>
            )}
            {BOOKABLE.includes(o.status) ? (
              <Button variant="secondary" onClick={() => setConfirm("cancel")}>
                Cancel courier
              </Button>
            ) : null}
          </div>
        </>
      ) : !open ? (
        <div className="p-4 sm:p-5">
          <p className="mb-3 text-sm text-muted">Compare courier rates for this parcel, then book. Shiprocket schedules the pickup and makes the label.</p>
          <Button variant="primary" className="w-full" onClick={() => setOpen(true)}>
            Compare couriers
          </Button>
        </div>
      ) : (
        <div className="p-4 sm:p-5">
          <form
            className="flex items-end gap-2"
            onSubmit={(e: FormEvent<HTMLFormElement>) => {
              e.preventDefault();
              const g = Number(new FormData(e.currentTarget).get("grams"));
              if (Number.isInteger(g) && g >= 50 && g <= 30000) setGrams(g);
            }}
          >
            <Field label="Parcel weight (grams)" hint="Products plus 100 g packing" className="flex-1">
              {(p) => (
                <input
                  {...p}
                  key={quote.data?.weightGrams}
                  name="grams"
                  type="number"
                  inputMode="numeric"
                  min={50}
                  max={30000}
                  step={10}
                  placeholder="e.g. 400"
                  defaultValue={quote.data?.weightGrams}
                  className={controlClass}
                />
              )}
            </Field>
            <Button type="submit" className="mb-7">
              Update
            </Button>
          </form>
          {quote.isPending ? (
            <Skeleton className="h-32" />
          ) : quote.error ? (
            <p role="alert" className="rounded-lg bg-berry/10 px-3 py-2 text-sm text-berry">
              {quote.error.message}
            </p>
          ) : couriers.length === 0 ? (
            <p className="text-sm text-muted">No courier delivers to {o.pincode}{o.paymentMethod === "cod" ? " with cash on delivery" : ""}.</p>
          ) : (
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium">Courier (cheapest first)</legend>
              <ul className="divide-y divide-line rounded-lg border border-line">
                {couriers.map((c) => (
                  <li key={c.courierId}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                      <input type="radio" name="courier" checked={chosen?.courierId === c.courierId} onChange={() => setPick(c.courierId)} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{c.name}</span>
                        <span className="block text-muted">{c.etaDays ? `About ${c.etaDays} day${c.etaDays === 1 ? "" : "s"}` : "Delivery time not given"}</span>
                      </span>
                      <span className="shrink-0 font-medium tabular-nums">{formatINR(c.rate)}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <Button variant="primary" className="mt-3 w-full" loading={book.isPending} onClick={() => setConfirm("book")}>
                Book {chosen?.name} · {formatINR(chosen?.rate ?? 0)}
              </Button>
            </fieldset>
          )}
          <button type="button" className="mt-2 min-h-11 w-full text-sm text-muted hover:text-ink hover:underline" onClick={() => setOpen(false)}>
            Close
          </button>
        </div>
      )}
      <ConfirmDialog
        open={confirm === "book"}
        title={`Book ${chosen?.name ?? "this courier"}?`}
        description={`${formatINR(chosen?.rate ?? 0)} is charged from your Shiprocket wallet now. The order moves to Packed and the courier comes to pick it up.`}
        confirmLabel="Book courier"
        tone="primary"
        busy={book.isPending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => book.mutate()}
      />
      <ConfirmDialog
        open={confirm === "cancel"}
        title="Cancel the courier booking?"
        description="Only before pickup. Shiprocket credits the charge back to your wallet. The order stays open so you can book again."
        confirmLabel="Cancel courier"
        tone="danger"
        busy={cancel.isPending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => cancel.mutate()}
      />
    </Panel>
  );
}

/** WhatsApp is the store's only support channel; a new COD order gets a ready confirm message (cuts RTO). */
function ContactActions({ detail }: { detail: Detail }) {
  const o = detail.order;
  const phone = normalizeIndianPhone(o.phone);
  if (phone.length !== 10) return null;
  const first = o.customerName.split(" ")[0] ?? o.customerName;
  const n = orderNumber(o.id);
  const text =
    o.paymentMethod === "cod" && o.status === "confirmed"
      ? `Hi ${first}, this is ${STORE_NAME}. Confirming your Cash on Delivery order #${n} for ${formatINR(o.total)}. Reply YES to confirm and we'll ship it.`
      : `Hi ${first}, this is ${STORE_NAME} about your order #${n}.`;
  return (
    <div className="flex flex-wrap gap-2 border-b border-line px-4 py-3 sm:px-5">
      <a href={`https://wa.me/91${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "sm")}>
        <ChatIcon size={16} /> WhatsApp
      </a>
      <a href={`tel:+91${phone}`} className={buttonClass("secondary", "sm")}>
        <PhoneIcon size={16} /> Call
      </a>
    </div>
  );
}

/** Print-only: what the packer and courier need, nothing else. */
function PackingSlip({ detail }: { detail: Detail }) {
  const { order: o, items } = detail;
  const collect = o.paymentMethod === "cod" && o.paymentStatus === "pending";
  return (
    <section className="hidden text-black print:block">
      <div className="flex items-baseline justify-between border-b border-black pb-3">
        <img src="/logo.svg" alt={STORE_NAME} width={130} height={30} className="h-[30px] w-auto" />
        <p className="text-sm">
          Order <span className="font-mono">#{orderNumber(o.id)}</span> · {shortDate(o.createdAt)}
        </p>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-6 text-sm">
        <div>
          <p className="text-xs font-semibold">SHIP TO</p>
          <p className="mt-1 font-semibold">{o.customerName}</p>
          <p>{o.address}</p>
          <p>
            {o.city}, {o.state} {o.pincode}
          </p>
          <p>Phone: {o.phone}</p>
        </div>
        <div className="text-right">
          <p className="text-xs font-semibold">PAYMENT</p>
          <p className="mt-1 text-lg font-semibold">{collect ? `COD: collect ${formatINR(o.total)}` : "Prepaid: collect nothing"}</p>
        </div>
      </div>
      <table className="mt-6 w-full text-sm">
        <thead>
          <tr className="border-b border-black text-left">
            <th className="py-1.5 font-semibold">Item</th>
            <th className="py-1.5 text-right font-semibold">Qty</th>
            <th className="w-20 py-1.5 text-right font-semibold">Packed</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.id} className="border-b border-black/30">
              <td className="py-2">
                {it.name}
                {it.variantLabel ? ` (${it.variantLabel})` : ""}
              </td>
              <td className="py-2 text-right tabular-nums">{it.qty}</td>
              <td className="py-2 text-right">☐</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-sm">{items.reduce((t, it) => t + it.qty, 0)} items in total.</p>
    </section>
  );
}

export default function OrderDetail() {
  const { id = "" } = useParams();
  const { data, error, isPending, refetch } = useQuery({ queryKey: qk.order(id), queryFn: () => api<Detail>(`/admin/orders/${id}`) });

  if (isPending) return <DetailSkeleton />;
  if (error) {
    return isNotFound(error) ? (
      <NotFound backTo={BACK.to} backLabel="All orders" />
    ) : (
      <>
        <PageHeader back={BACK} title="Order" />
        <ErrorState error={error} onRetry={() => void refetch()} />
      </>
    );
  }

  const { order: o, items, events } = data;
  const itemCount = items.reduce((n, it) => n + it.qty, 0);

  return (
    <>
      <PackingSlip detail={data} />
      <div className="print:hidden">
      <PageHeader
        back={BACK}
        title={
          <>
            Order <span className="font-mono text-[0.85em] tracking-tight">#{orderNumber(o.id)}</span>
          </>
        }
        badge={<StatusBadge status={o.status} />}
        subtitle={`Placed ${dateTime(o.createdAt)}`}
        actions={
          o.status === "cancelled" ? null : (
            <Button onClick={() => window.print()}>
              <PrinterIcon /> Packing slip
            </Button>
          )
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel title={itemCount === 1 ? "1 item" : `${itemCount} items`}>
          <ul className="divide-y divide-line">
            {items.map((it) => (
              <li key={it.id} className="flex items-center gap-3 px-4 py-3 text-sm sm:px-5">
                <Thumb src={it.image} size="lg" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{it.name}</span>
                  <span className="block text-muted">
                    {it.variantLabel ? `${it.variantLabel} · ` : ""}
                    Qty {it.qty} · {formatINR(it.price)} each
                  </span>
                </span>
                <span className="shrink-0 font-medium tabular-nums">{formatINR(it.price * it.qty)}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-1.5 border-t border-line px-4 py-3 text-sm sm:px-5">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Subtotal</dt>
              <dd className="tabular-nums">{formatINR(o.subtotal)}</dd>
            </div>
            {o.discount > 0 ? (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Discount{o.couponCode ? ` (${o.couponCode})` : ""}</dt>
                <dd className="text-leaf tabular-nums">−{formatINR(o.discount)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Shipping</dt>
              <dd className="tabular-nums">{o.shipping === 0 ? "Free" : formatINR(o.shipping)}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-line pt-2 font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatINR(o.total)}</dd>
            </div>
          </dl>
        </Panel>

        <div className="space-y-4 lg:sticky lg:top-6 lg:row-span-3">
          <StatusForm detail={data} />
          <PaymentPanel detail={data} />
          <ShipmentPanel detail={data} />
        </div>

        <Panel
          title="Customer & delivery"
          action={
            <Link to={`/orders?q=${encodeURIComponent(o.email)}`} className="inline-flex min-h-11 items-center text-sm text-primary hover:underline md:min-h-0">
              All their orders
            </Link>
          }
        >
          <ContactActions detail={data} />
          <DetailRows
            className="p-4 sm:p-5"
            rows={[
              { label: "Name", value: o.customerName },
              { label: "Phone", value: o.phone ? <a className="text-primary hover:underline" href={`tel:${o.phone}`}>{o.phone}</a> : null },
              { label: "Email", value: <a className="break-all text-primary hover:underline" href={`mailto:${o.email}`}>{o.email}</a>, wide: true },
              { label: "Address", value: `${o.address}, ${o.city}, ${o.state} ${o.pincode}`, wide: true },
            ]}
          />
        </Panel>

        <Panel title="Timeline">
          <div className="p-4 sm:p-5">
            <OrderTracker status={o.status} courier={o.courier} trackingNumber={o.trackingNumber} events={events} />
          </div>
        </Panel>
      </div>
      </div>
    </>
  );
}
