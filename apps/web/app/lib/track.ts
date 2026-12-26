import type { AnalyticsEvent } from "@lux/core/analytics";
import { API_URL } from "@lux/ui/api";

type TrackedEvent = Omit<AnalyticsEvent, "sessionId" | "path">;

/** Random per-tab id; ties one visit's funnel steps together without PII. */
function sessionId(): string {
  try {
    let id = sessionStorage.getItem("lux.sid");
    if (!id) {
      id = crypto.randomUUID().replace(/-/g, "");
      sessionStorage.setItem("lux.sid", id);
    }
    return id;
  } catch {
    return "nostorage";
  }
}

/** Fire-and-forget funnel event. text/plain keeps sendBeacon free of CORS preflight. */
export function track(event: TrackedEvent): void {
  if (typeof navigator === "undefined" || !navigator.sendBeacon) return;
  const body = JSON.stringify({ ...event, sessionId: sessionId(), path: location.pathname });
  navigator.sendBeacon(`${API_URL}/events`, new Blob([body], { type: "text/plain" }));
}
