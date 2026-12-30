// The admin bell (D-12): unread badge polled once a minute while the tab is
// visible, the list fetched only when opened, and the web-push opt-in.
import { useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@lux/ui/api";
import { BellIcon } from "../ui/icons";
import { Button, Spinner } from "../ui/button";
import { toast } from "../ui/toast";
import { cx, dateTime, qk } from "../../lib";
import { usePush } from "../../use-push";

interface Notification {
  id: number;
  type: string;
  title: string;
  body: string | null;
  url: string | null;
  readAt: string | null;
  createdAt: string;
}

const KEY = ["notifications"] as const;

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const push = usePush();

  // React Query doesn't poll hidden tabs, so this costs one cheap COUNT per visible minute.
  const unread = useQuery({
    queryKey: [...KEY, "unread"],
    queryFn: () => api<{ count: number }>("/admin/notifications/unread-count"),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
  const count = unread.data?.count ?? 0;

  const list = useQuery({
    queryKey: [...KEY, "list"],
    queryFn: () => api<{ notifications: Notification[] }>("/admin/notifications?limit=20"),
    enabled: open,
  });

  // A new order or cancel arrived: refresh the screens that show orders.
  const seen = useRef(count);
  useEffect(() => {
    if (count > seen.current) {
      queryClient.invalidateQueries({ queryKey: qk.lists("orders") });
      queryClient.invalidateQueries({ queryKey: qk.stats });
      if (open) queryClient.invalidateQueries({ queryKey: [...KEY, "list"] });
    }
    seen.current = count;
  }, [count, open, queryClient]);

  const markRead = useMutation({
    mutationFn: (id?: number) => api("/admin/notifications/read", { body: id ? { id } : {} }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function openRow(n: Notification) {
    if (!n.readAt) markRead.mutate(n.id);
    setOpen(false);
    if (n.url) navigate(n.url);
  }

  async function turnOn() {
    await push.enable();
    if (Notification.permission === "granted") toast("Alerts are on for this device.");
    else if (Notification.permission === "denied") toast("Alerts are blocked. Allow notifications for this site in the browser settings.", "error");
  }

  const items = list.data?.notifications ?? [];
  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={count ? `Notifications, ${count} unread` : "Notifications"}
        className="relative flex size-11 items-center justify-center rounded-lg text-ink transition-colors hover:bg-cream-dark lg:size-10"
      >
        <BellIcon size={20} />
        {count ? (
          <span className="pop-in absolute top-1.5 right-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-berry px-1 text-[11px] font-semibold leading-none text-cream">
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          id={panelId}
          role="group"
          aria-label="Notifications"
          className="pop-in fixed inset-x-2 top-[60px] z-1000 flex max-h-[75dvh] flex-col overflow-hidden rounded-xl border border-line bg-white shadow-lift lg:absolute lg:inset-x-auto lg:top-full lg:left-0 lg:mt-2 lg:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
            <p className="text-sm font-semibold">Notifications</p>
            <Button variant="ghost" size="sm" loading={markRead.isPending} disabled={!count} onClick={() => markRead.mutate(undefined)}>
              Mark all read
            </Button>
          </div>

          {push.supported && push.permission === "default" ? (
            <div className="flex items-center gap-3 border-b border-line bg-cream px-4 py-3 text-sm">
              <p className="min-w-0 flex-1">Get an alert on this device for new orders and cancellations.</p>
              <Button variant="primary" size="sm" loading={push.busy} onClick={turnOn}>
                Turn on
              </Button>
            </div>
          ) : push.supported && push.permission === "denied" ? (
            <p className="border-b border-line bg-cream px-4 py-3 text-sm text-muted">
              Alerts are blocked on this device. Allow notifications for this site in the browser settings to get them.
            </p>
          ) : null}

          <div className="overflow-y-auto" aria-live="polite" aria-busy={list.isLoading || undefined}>
            {list.isLoading ? (
              <div className="flex justify-center p-6 text-muted">
                <Spinner />
              </div>
            ) : list.isError ? (
              <p className="p-4 text-sm text-berry">Couldn't load notifications. Close and open the bell to try again.</p>
            ) : items.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted">Nothing yet. New orders and cancellations show up here.</p>
            ) : (
              <ul className="divide-y divide-line">
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => openRow(n)}
                      className={cx("flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-cream", !n.readAt && "bg-primary/5")}
                    >
                      <span
                        aria-hidden="true"
                        className={cx("mt-1.5 size-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : n.type === "order_cancelled" ? "bg-berry" : "bg-primary")}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{n.title}</span>
                        {n.body ? <span className="mt-0.5 block text-sm text-muted">{n.body}</span> : null}
                        <span className="mt-1 block text-xs text-muted">
                          {dateTime(n.createdAt)}
                          {n.readAt ? "" : <span className="sr-only"> · unread</span>}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
