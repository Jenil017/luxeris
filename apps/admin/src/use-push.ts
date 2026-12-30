// Web push for this browser (D-12): permission, subscribe, bind to the admin.
// The VAPID public key comes from the API, so it always matches the signing pair.
import { useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@lux/ui/api";

const supported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Subscribe this browser (reusing its endpoint) and bind it to the signed-in admin. */
async function subscribe(publicKey: string) {
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));
  const { endpoint, keys } = sub.toJSON();
  await api("/admin/push/subscribe", { body: { endpoint, keys } });
}

export function usePush() {
  const { data } = useQuery({
    queryKey: ["push-key"],
    queryFn: () => api<{ publicKey: string | null }>("/admin/push/key"),
    staleTime: Infinity,
    enabled: supported(),
  });
  const publicKey = data?.publicKey ?? null;
  const [permission, setPermission] = useState<NotificationPermission>(() => (supported() ? Notification.permission : "denied"));
  const [busy, setBusy] = useState(false);

  // Auto-bind: permission already granted → silently (re)subscribe on load, so this
  // browser's endpoint stays bound and a rotated subscription is picked up.
  useEffect(() => {
    if (permission === "granted" && publicKey) subscribe(publicKey).catch(() => {});
  }, [permission, publicKey]);

  /** Ask (no prompt if already granted), then subscribe. Needs a user gesture on iOS. */
  const enable = useCallback(async () => {
    if (!supported() || !publicKey) return;
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result === "granted") await subscribe(publicKey);
  }, [publicKey]);

  /** Wraps enable so the UI can show a busy state and never double-fires. */
  const run = useCallback(
    async (fn: () => Promise<unknown>) => {
      if (busy) return;
      setBusy(true);
      try {
        await fn();
      } finally {
        setBusy(false);
      }
    },
    [busy],
  );

  return { supported: supported() && !!publicKey, permission, busy, enable: () => run(enable) };
}
