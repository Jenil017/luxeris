import { CheckIcon, XIcon } from "./icons";
import {
  FULFILLMENT_STEPS,
  STATUS_LABEL,
  stepIndex,
} from "@lux/core/orders";

interface TrackerEvent {
  status: string;
  note: string | null;
  createdAt: Date | string;
}

function fmt(d: Date | string) {
  return new Date(d).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function OrderTracker({
  status,
  courier,
  trackingNumber,
  events,
}: {
  status: string;
  courier?: string | null;
  trackingNumber?: string | null;
  events: TrackerEvent[];
}) {
  // Returned to sender ends the tracker the same way a cancel does.
  const cancelled = status === "cancelled" || status === "rto";
  const currentIndex = stepIndex(status);

  // Latest timestamp reached for each step status.
  const timeByStatus = new Map<string, Date | string>();
  for (const e of events) {
    if (!timeByStatus.has(e.status)) timeByStatus.set(e.status, e.createdAt);
  }

  return (
    <div>
      {cancelled ? (
        <div className="flex items-center gap-3 rounded-card border border-berry/40 bg-berry/5 px-5 py-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-berry text-cream">
            <XIcon size={18} />
          </span>
          <div>
            <p className="font-medium text-berry">{status === "rto" ? "Returned to us" : "Order cancelled"}</p>
            <p className="text-sm text-muted">
              {status === "rto"
                ? "The courier couldn't deliver this order and is bringing it back. Message us on WhatsApp to arrange it again."
                : "If this is unexpected, please contact support."}
            </p>
          </div>
        </div>
      ) : (
        <ol className="relative">
          {FULFILLMENT_STEPS.map((step, i) => {
            const done = i < currentIndex;
            const current = i === currentIndex;
            const reached = i <= currentIndex;
            const isLast = i === FULFILLMENT_STEPS.length - 1;
            const time = timeByStatus.get(step.key);
            return (
              <li key={step.key} className="flex gap-4 pb-6 last:pb-0">
                <div className="flex flex-col items-center">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${
                      reached
                        ? "border-primary bg-primary text-cream"
                        : "border-line bg-cream text-line"
                    }`}
                  >
                    {done ? (
                      <CheckIcon size={16} />
                    ) : (
                      <span className="h-2 w-2 rounded-full bg-current" />
                    )}
                  </span>
                  {!isLast ? (
                    <span
                      className={`mt-1 w-0.5 flex-1 ${
                        i < currentIndex ? "bg-primary" : "bg-line"
                      }`}
                    />
                  ) : null}
                </div>
                <div className="pb-2 pt-1">
                  <p
                    className={`font-medium ${current ? "text-primary" : reached ? "text-ink" : "text-muted"}`}
                  >
                    {step.label}
                  </p>
                  {time ? (
                    <p className="text-xs text-muted">{fmt(time)}</p>
                  ) : current ? (
                    <p className="text-xs text-muted">In progress…</p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {(courier || trackingNumber) && !cancelled ? (
        <div className="mt-4 rounded-card border border-line bg-cream-dark p-4 text-sm">
          {courier ? (
            <p>
              <span className="text-muted">Courier:</span> {courier}
            </p>
          ) : null}
          {trackingNumber ? (
            <p>
              <span className="text-muted">Tracking #:</span> {trackingNumber}
            </p>
          ) : null}
        </div>
      ) : null}

      {events.length > 0 ? (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-primary">
            View full history
          </summary>
          <ul className="mt-3 space-y-2 text-sm">
            {events.map((e, i) => (
              <li key={i} className="flex justify-between gap-4 border-b border-line pb-2">
                <span>
                  {STATUS_LABEL[e.status] ?? e.status}
                  {e.note ? <span className="text-muted"> — {e.note}</span> : null}
                </span>
                <span className="shrink-0 text-xs text-muted">{fmt(e.createdAt)}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
