import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@lux/ui/api";
import { orderNumber } from "@lux/core/orders";
import { Button } from "../ui/button";
import { useModal } from "../ui/confirm-dialog";
import { controlClass, Field } from "../ui/field";
import { ErrorState, Panel, Skeleton } from "../ui/page";
import { toast } from "../ui/toast";
import { StockLevel } from "../ui/status-badge";
import { useSettings } from "../../use-config";
import { cx, dateTime, qk } from "../../lib";
import type { StockMovement, StockUnit } from "../../types";

interface StockPage {
  units: StockUnit[];
  movements: StockMovement[];
  nextCursor: number | null;
}

const REASON_LABEL: Record<string, string> = {
  opening: "Opening stock",
  order: "Ordered",
  cancel: "Order cancelled",
  edit: "Order edited",
  return: "Returned",
  rto: "Parcel returned (RTO)",
  restock: "Restocked",
  adjust: "Correction",
  damage: "Damaged or lost",
};

const REASONS = [
  { value: "restock", label: "Restock", hint: "New units arrived" },
  { value: "adjust", label: "Correction", hint: "A count didn't match" },
  { value: "damage", label: "Damaged or lost", hint: "Units written off" },
] as const;
type Reason = (typeof REASONS)[number]["value"];

const stockKey = (productId: string) => ["stock", productId] as const;

function AdjustDialog({ productId, units, onClose }: { productId: string; units: StockUnit[]; onClose: () => void }) {
  const ref = useModal(true);
  const formRef = useRef<HTMLFormElement>(null);
  const queryClient = useQueryClient();
  const [reason, setReason] = useState<Reason>("restock");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const sized = units.some((u) => u.id != null);

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => api(`/admin/products/${productId}/stock`, { method: "POST", body }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: stockKey(productId) }),
        queryClient.invalidateQueries({ queryKey: qk.product(productId) }),
        queryClient.invalidateQueries({ queryKey: qk.lists("products") }),
        queryClient.invalidateQueries({ queryKey: qk.stats }),
      ]);
      toast("Stock updated.");
      onClose();
    },
    onError: (err) => {
      setErrors(err instanceof ApiError ? err.fieldErrors : {});
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
    },
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const qty = Math.trunc(Number(form.get("qty") || 0));
    // Restock adds and damage removes, so the admin types a plain count for those.
    const change = reason === "restock" ? Math.abs(qty) : reason === "damage" ? -Math.abs(qty) : qty;
    save.mutate({
      variantId: sized ? Number(form.get("variantId")) || null : null,
      change,
      reason,
      note: String(form.get("note") ?? ""),
    });
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="adjust-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!save.isPending) onClose();
      }}
      className="sheet m-auto w-full max-w-md rounded-2xl bg-white p-0 text-ink shadow-lift backdrop:bg-ink/40 max-sm:mb-0 max-sm:max-w-none max-sm:rounded-b-none"
    >
      <form ref={formRef} onSubmit={onSubmit}>
        <h2 id="adjust-title" className="border-b border-line px-5 py-4 font-sans text-lg font-semibold tracking-tight">
          Adjust stock
        </h2>
        <div className="px-5 pt-4">
          <fieldset className="mb-4">
            <legend className="mb-1.5 text-[13px] font-medium">What happened?</legend>
            <div className="grid gap-2">
              {REASONS.map((r) => (
                <label key={r.value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line px-3 has-checked:border-primary has-checked:bg-primary/5">
                  <input type="radio" name="reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="size-5 accent-primary" />
                  <span className="text-sm">
                    <span className="font-medium">{r.label}</span> <span className="text-muted">· {r.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {sized ? (
            <Field label="Size" required error={errors.variantId}>
              {(a) => (
                <select {...a} name="variantId" defaultValue={String(units[0]?.id ?? "")} className={controlClass}>
                  {units.map((u) => (
                    <option key={u.id} value={String(u.id)}>
                      {u.label} · {u.stock} in stock
                    </option>
                  ))}
                </select>
              )}
            </Field>
          ) : null}
          <Field
            label={reason === "adjust" ? "Change (+ or −)" : reason === "restock" ? "Units added" : "Units written off"}
            required
            error={errors.change}
            hint={reason === "adjust" ? "e.g. 3 to add, -2 to remove" : undefined}
          >
            {(a) => <input {...a} name="qty" type="number" inputMode="numeric" step={1} min={reason === "adjust" ? undefined : 1} placeholder={reason === "adjust" ? "e.g. -2" : "e.g. 24"} className={controlClass} />}
          </Field>
          <Field label="Note" error={errors.note} hint="Supplier, bill number or what was counted">
            {(a) => <input {...a} name="note" maxLength={300} placeholder="e.g. Bill #2231 from Shree Traders" className={controlClass} />}
          </Field>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end">
          <Button onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={save.isPending}>
            Save
          </Button>
        </div>
      </form>
    </dialog>
  );
}

/** Stock per unit, the Adjust stock action and the full movement history. */
export default function StockPanel({ productId }: { productId: string }) {
  const [adjusting, setAdjusting] = useState(false);
  const { lowStockAt, criticalStockAt } = useSettings();
  const q = useInfiniteQuery({
    queryKey: stockKey(productId),
    queryFn: ({ pageParam }) => api<StockPage>(`/admin/products/${productId}/stock${pageParam ? `?cursor=${pageParam}` : ""}`),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const units = q.data?.pages[0]?.units ?? [];
  const movements = q.data?.pages.flatMap((p) => p.movements) ?? [];
  const unitLabel = (variantId: number | null) => units.find((u) => u.id === variantId)?.label;

  return (
    <Panel
      title="Stock"
      action={
        <Button size="sm" variant="primary" onClick={() => setAdjusting(true)} disabled={q.isPending || !!q.error}>
          Adjust stock
        </Button>
      }
    >
      {q.isPending ? (
        <div aria-hidden="true" className="space-y-3 p-4 sm:p-5">
          <Skeleton className="h-10" />
          <Skeleton className="h-24" />
        </div>
      ) : q.error ? (
        <div className="p-4">
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </div>
      ) : (
        <>
          <ul className="grid gap-2 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
            {units.map((u) => (
              <li key={u.id ?? "single"} className="rounded-lg border border-line px-3 py-2.5">
                <p className="truncate text-sm font-medium">{u.label ?? "On hand"}</p>
                <p className="mt-0.5 flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate font-mono text-xs text-muted">{u.sku ?? "No SKU"}</span>
                  <StockLevel n={u.stock} lowAt={lowStockAt} criticalAt={criticalStockAt} />
                </p>
              </li>
            ))}
          </ul>
          <h3 className="border-t border-line px-4 pt-3 text-[13px] font-semibold text-muted sm:px-5">History</h3>
          {movements.length === 0 ? (
            <p className="px-4 py-4 text-sm text-muted sm:px-5">No stock changes yet. Orders and adjustments show here.</p>
          ) : (
            <ul className="max-h-[28rem] divide-y divide-line overflow-y-auto">
              {movements.map((m) => (
                <li key={m.id} className="flex items-start gap-3 px-4 py-2.5 text-sm sm:px-5">
                  <span className={cx("w-14 shrink-0 text-right font-medium tabular-nums", m.change > 0 ? "text-leaf" : "text-berry")}>
                    {m.change > 0 ? `+${m.change}` : m.change}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block">
                      {REASON_LABEL[m.reason] ?? m.reason}
                      {unitLabel(m.variantId) ? <span className="text-muted"> · {unitLabel(m.variantId)}</span> : null}
                      {m.orderId ? (
                        <>
                          {" · "}
                          <Link to={`/orders/${m.orderId}`} className="text-primary underline-offset-2 hover:underline">
                            #{orderNumber(m.orderId)}
                          </Link>
                        </>
                      ) : null}
                    </span>
                    <span className="block text-xs text-muted">
                      {dateTime(m.createdAt)}
                      {m.note ? ` · ${m.note}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-muted">= {m.balance}</span>
                </li>
              ))}
            </ul>
          )}
          {q.hasNextPage ? (
            <div className="border-t border-line p-3 text-center">
              <Button size="sm" variant="ghost" loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
                Show older
              </Button>
            </div>
          ) : null}
        </>
      )}
      {adjusting ? <AdjustDialog productId={productId} units={units} onClose={() => setAdjusting(false)} /> : null}
    </Panel>
  );
}
