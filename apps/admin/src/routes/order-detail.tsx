import { useRef, useState, type FormEvent } from "react";
import { useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@lux/ui/api";
import OrderTracker from "@lux/ui/order-tracker";
import { formatINR } from "@lux/core/format";
import { ALL_STATUSES, STATUS_LABEL, orderNumber } from "@lux/core/orders";
import { Button } from "../components/ui/button";
import { ConfirmDialog } from "../components/ui/confirm-dialog";
import { controlClass, Field } from "../components/ui/field";
import { DetailRows, ErrorState, isNotFound, NotFound, PageHeader, Panel, Skeleton } from "../components/ui/page";
import { METHOD_LABEL, PaymentBadge, StatusBadge } from "../components/ui/status-badge";
import { toast } from "../components/ui/toast";
import { dateTime, qk } from "../lib";
import type { OrderDetail as Detail } from "../types";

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
      toast(`Order #${orderNumber(o.id)} marked ${STATUS_LABEL[String(body.get("status"))] ?? "updated"}.`);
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
    setPending(new FormData(e.currentTarget));
  }

  const next = pending ? String(pending.get("status")) : "";
  return (
    <Panel title="Update status">
      {/* key: a refetched order resets the defaults to the saved values */}
      <form key={`${o.status}-${o.courier}-${o.trackingNumber}`} ref={formRef} onSubmit={onSubmit} className="p-4 sm:p-5">
        <Field label="Status" required>
          {(p) => (
            <select {...p} name="status" defaultValue={o.status} className={controlClass}>
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s] ?? s}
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
          Update status
        </Button>
      </form>

      <ConfirmDialog
        open={pending !== null}
        title={`Mark order #${orderNumber(o.id)} as ${STATUS_LABEL[next] ?? next}?`}
        description={
          next === "cancelled"
            ? "The customer will see this order as cancelled on their tracking page. Refunds for online payments are handled in Cashfree."
            : "This adds a step to the order's timeline, which the customer sees on their tracking page."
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
  const isCod = o.paymentMethod === "cod";
  const next = o.paymentStatus === "paid" ? "pending" : "paid";
  const blocked = next === "paid" && o.status === "cancelled";

  const update = useMutation({
    mutationFn: () => {
      const body = new FormData();
      body.set("paymentStatus", next);
      return api(`/admin/orders/${o.id}/payment`, { method: "POST", body });
    },
    onSuccess: async () => {
      toast(next === "paid" ? `Cash received for order #${orderNumber(o.id)}.` : `Order #${orderNumber(o.id)} marked unpaid.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.order(String(o.id)) }),
        queryClient.invalidateQueries({ queryKey: qk.lists("orders") }),
        queryClient.invalidateQueries({ queryKey: qk.stats }),
      ]);
    },
    onSettled: () => setConfirming(false),
  });

  return (
    <Panel title="Payment">
      <DetailRows
        className="p-4 sm:grid-cols-2 sm:p-5"
        rows={[
          { label: "Method", value: METHOD_LABEL[o.paymentMethod] ?? o.paymentMethod },
          { label: "Status", value: <PaymentBadge status={o.paymentStatus} /> },
        ]}
      />
      {isCod && (
        <div className="border-t border-line p-4 sm:p-5">
          {blocked ? (
            <p className="text-sm text-muted">Cancelled orders can't be marked paid.</p>
          ) : (
            <Button
              variant={next === "paid" ? "primary" : "secondary"}
              className="w-full"
              loading={update.isPending}
              onClick={() => setConfirming(true)}
            >
              {next === "paid" ? "Mark cash received" : "Mark as unpaid"}
            </Button>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        title={next === "paid" ? `Cash received for order #${orderNumber(o.id)}?` : `Mark order #${orderNumber(o.id)} unpaid?`}
        description={
          next === "paid"
            ? `Confirm you've collected ${formatINR(o.total)} for this order. It will count toward revenue and leave the "COD to collect" list.`
            : "Use this only to correct a mistake. The order goes back to the \"COD to collect\" list."
        }
        confirmLabel={next === "paid" ? "Mark cash received" : "Mark as unpaid"}
        tone={next === "paid" ? "primary" : "danger"}
        busy={update.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={() => update.mutate()}
      />
    </Panel>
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
      <PageHeader
        back={BACK}
        title={
          <>
            Order <span className="font-mono text-[0.85em] tracking-tight">#{orderNumber(o.id)}</span>
          </>
        }
        badge={<StatusBadge status={o.status} />}
        subtitle={`Placed ${dateTime(o.createdAt)}`}
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel title={`Items · ${itemCount}`}>
          <ul className="divide-y divide-line">
            {items.map((it) => (
              <li key={it.id} className="flex items-start justify-between gap-3 px-4 py-3 text-sm sm:px-5">
                <span className="min-w-0">
                  <span className="block font-medium">{it.name}</span>
                  <span className="block text-xs text-muted">
                    {it.variantLabel ? `${it.variantLabel} · ` : ""}
                    {it.qty} × {formatINR(it.price)}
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
        </div>

        <Panel title="Customer & delivery">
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
    </>
  );
}
